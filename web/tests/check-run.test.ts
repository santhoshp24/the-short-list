/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles for loosely typed API shapes */
import { describe, expect, it, vi } from "vitest";
import { runCheck, type StreamFn } from "@/lib/check/run";

type Block = { type: "text"; deltas: string[] } | { type: string };
type Turn = { blocks: Block[]; stop_reason: string } | Error;

function fakeStream(turns: Turn[]) {
  const calls: any[] = [];
  const signals: (AbortSignal | undefined)[] = [];
  const fn: StreamFn = (params, signal) => {
    calls.push(structuredClone(params));
    signals.push(signal);
    const turn = turns[calls.length - 1];
    const listeners: Record<string, ((x: any) => void)[]> = { text: [], streamEvent: [] };
    return {
      on(e: "text" | "streamEvent", f: (x: any) => void) {
        listeners[e].push(f);
        return this;
      },
      async finalMessage() {
        if (turn instanceof Error) throw turn;
        const content: unknown[] = [];
        turn.blocks.forEach((b, index) => {
          listeners.streamEvent.forEach((f) => f({ type: "content_block_start", index, content_block: { type: b.type } }));
          if ("deltas" in b) {
            b.deltas.forEach((d) => listeners.text.forEach((f) => f(d)));
            content.push({ type: "text", text: b.deltas.join("") });
          } else content.push({ type: b.type });
        });
        return { content, stop_reason: turn.stop_reason };
      },
    };
  };
  return { fn, calls, signals };
}

const params = { model: "m", tools: [{ type: "web_search_20250305" }], messages: [{ role: "user", content: "GDP grew 8%" }] };
const t = (...deltas: string[]) => ({ type: "text" as const, deltas });

describe("runCheck", () => {
  it("forwards text as it arrives and joins it", async () => {
    const { fn } = fakeStream([{ blocks: [t("VERDICT: ", "False")], stop_reason: "end_turn" }]);
    const seen: string[] = [];
    const r = await runCheck(fn, params, (d) => seen.push(d));
    expect(seen).toEqual(["VERDICT: ", "False"]);
    expect(r).toMatchObject({ text: "VERDICT: False", stopReason: "end_turn" });
  });

  it("starts text after a tool call on a new paragraph, so a VERDICT line stays on its own line", async () => {
    const { fn } = fakeStream([
      { blocks: [t("Checking RBI data."), { type: "server_tool_use" }, { type: "web_search_tool_result" }, t("VERDICT: False\nBody")], stop_reason: "end_turn" },
    ]);
    const seen: string[] = [];
    const r = await runCheck(fn, params, (d) => seen.push(d));
    expect(r.text).toBe("Checking RBI data.\n\nVERDICT: False\nBody");
    expect(seen.join("")).toBe(r.text);
  });

  it("adds no separator between adjacent text blocks (citations split text)", async () => {
    const { fn } = fakeStream([{ blocks: [t("Debt was "), t("₹4.42 lakh crore"), t(" [1].")], stop_reason: "end_turn" }]);
    expect((await runCheck(fn, params, () => {})).text).toBe("Debt was ₹4.42 lakh crore [1].");
  });

  it("continues after a pause with the paused answer and the same tools", async () => {
    const { fn, calls } = fakeStream([
      { blocks: [t("Looking…"), { type: "server_tool_use" }], stop_reason: "pause_turn" },
      { blocks: [t("VERDICT: Accurate")], stop_reason: "end_turn" },
    ]);
    const r = await runCheck(fn, params, () => {});
    expect(calls).toHaveLength(2);
    expect(calls[1].tools).toEqual(params.tools);
    expect(calls[1].messages).toEqual([...params.messages, { role: "assistant", content: [{ type: "text", text: "Looking…" }, { type: "server_tool_use" }] }]);
    expect(r.text).toBe("Looking…\n\nVERDICT: Accurate");
    expect(r.content).toHaveLength(3);
  });

  it("reports why it stopped", async () => {
    const { fn } = fakeStream([{ blocks: [t("partial")], stop_reason: "max_tokens" }]);
    expect((await runCheck(fn, params, () => {})).stopReason).toBe("max_tokens");
  });

  it("passes the cancel signal to every request", async () => {
    const { fn, signals } = fakeStream([{ blocks: [], stop_reason: "pause_turn" }, { blocks: [], stop_reason: "end_turn" }]);
    const ctl = new AbortController();
    await runCheck(fn, params, () => {}, { signal: ctl.signal });
    expect(signals).toEqual([ctl.signal, ctl.signal]);
  });

  it("gives up after too many pauses", async () => {
    const pause = { blocks: [t("")], stop_reason: "pause_turn" };
    const { fn } = fakeStream([pause, pause, pause, pause, pause, pause]);
    await expect(runCheck(fn, params, () => {}, { maxContinuations: 4 })).rejects.toThrow(/too many steps/);
  });

  it("passes on a failed stream", async () => {
    const { fn } = fakeStream([new Error("overloaded")]);
    await expect(runCheck(fn, params, vi.fn())).rejects.toThrow("overloaded");
  });
});
