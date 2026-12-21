/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles for loosely typed API shapes */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: vi.fn(async () => ({ auth: { getUser } })) }));
const store = {
  createConversation: vi.fn(),
  getConversation: vi.fn(),
  addMessage: vi.fn(),
};
vi.mock("@/lib/check/store", () => store);
vi.mock("@/lib/check/client", () => ({ anthropicStream: vi.fn(), checkModel: () => "claude-test" }));
const runCheck = vi.fn();
vi.mock("@/lib/check/run", () => ({ runCheck: (...a: unknown[]) => runCheck(...a) }));

const USER = { id: "u-1", email: "santosh@example.com" };
const CONV = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";

async function post(body: unknown) {
  const { POST } = await import("@/app/api/check/route");
  return POST(new NextRequest("https://site.com/api/check", { method: "POST", body: JSON.stringify(body) }));
}
async function events(res: Response) {
  const { createSseParser } = await import("@/lib/check/sse");
  const out: [string, any][] = [];
  createSseParser((t, d) => out.push([t, d]))(await res.text());
  return out;
}

beforeEach(() => {
  process.env.ALLOWED_EMAIL = "santosh@example.com";
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: USER } });
  store.createConversation.mockResolvedValue(CONV);
  store.addMessage.mockResolvedValueOnce("m-user").mockResolvedValueOnce("m-answer");
});

describe("POST /api/check", () => {
  it("refuses anyone but the owner", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "x", email: "stranger@example.com" } } });
    expect((await post({ message: "hi" })).status).toBe(401);
    expect(runCheck).not.toHaveBeenCalled();
  });

  it("rejects an oversized message before saving anything", async () => {
    const res = await post({ message: "x".repeat(4001) });
    expect(res.status).toBe(400);
    expect(store.createConversation).not.toHaveBeenCalled();
  });

  it("starts a conversation, streams the answer and saves both turns", async () => {
    const order: string[] = [];
    store.addMessage.mockReset().mockImplementation(async (_sb: unknown, m: { role: string }) => {
      order.push("save-" + m.role);
      return m.role === "user" ? "m-user" : "m-answer";
    });
    runCheck.mockImplementation(async (_s: unknown, _p: unknown, onText: (d: string) => void) => {
      order.push("run");
      onText("VERDICT: False\n");
      onText("Text [1]");
      return { text: "VERDICT: False\nText [1]", content: [{ type: "text", text: "x", citations: [{ url: "https://rbi.org.in/a", title: "RBI" }] }] };
    });
    const res = await post({ message: "Telangana debt is ₹1 lakh crore\nper a speech" });
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const ev = await events(res);
    expect(store.createConversation).toHaveBeenCalledWith(expect.anything(), "u-1", "Telangana debt is ₹1 lakh crore");
    expect(order).toEqual(["save-user", "run", "save-assistant"]);
    expect(ev[0]).toEqual(["meta", { conversationId: CONV }]);
    expect(ev.filter(([t]) => t === "text").map(([, d]) => d.delta).join("")).toBe("VERDICT: False\nText [1]");
    expect(ev.at(-1)).toEqual(["done", { messageId: "m-answer", verdicts: ["False"], sources: [{ url: "https://rbi.org.in/a", title: "RBI" }] }]);
    expect(store.addMessage).toHaveBeenLastCalledWith(expect.anything(), {
      conversationId: CONV, userId: "u-1", role: "assistant", content: "VERDICT: False\nText [1]", verdicts: ["False"], sources: [{ url: "https://rbi.org.in/a", title: "RBI" }],
    });
  });

  it("sends earlier turns with a follow-up", async () => {
    store.getConversation.mockResolvedValue({ id: CONV, title: "t", messages: [
      { role: "user", content: "GDP grew 8%" }, { role: "assistant", content: "VERDICT: Accurate\n..." },
    ] });
    runCheck.mockResolvedValue({ text: "ok", content: [] });
    await events(await post({ conversationId: CONV, message: "real or nominal?" }));
    expect(store.createConversation).not.toHaveBeenCalled();
    const params = runCheck.mock.calls[0][1];
    expect(params.model).toBe("claude-test");
    expect(params.messages).toEqual([
      { role: "user", content: "GDP grew 8%" }, { role: "assistant", content: "VERDICT: Accurate\n..." }, { role: "user", content: "real or nominal?" },
    ]);
  });

  it("returns 404 for a conversation that isn't there", async () => {
    store.getConversation.mockResolvedValue(null);
    expect((await post({ conversationId: CONV, message: "hi" })).status).toBe(404);
  });

  it("reports a failed check, saves no half answer, and frees the user for the next one", async () => {
    runCheck.mockRejectedValueOnce(new Error("upstream boom with secret-ish detail"));
    const ev = await events(await post({ message: "GDP grew 8%" }));
    expect(ev.at(-1)?.[0]).toBe("error");
    expect(ev.at(-1)?.[1].message).not.toContain("secret-ish");
    expect(store.addMessage).toHaveBeenCalledTimes(1); // only the user's turn
    runCheck.mockResolvedValueOnce({ text: "ok", content: [] });
    store.addMessage.mockResolvedValue("m");
    const again = await post({ message: "try again" });
    expect(again.status).toBe(200);
    await again.text();
  });

  it("refuses a second check while one is running", async () => {
    let finish!: (v: unknown) => void;
    runCheck.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = await post({ message: "one" });
    const reading = first.text();
    await vi.waitFor(() => expect(runCheck).toHaveBeenCalled());
    const second = await post({ message: "two" });
    expect(second.status).toBe(409);
    finish({ text: "done", content: [] });
    await reading;
  });
});
