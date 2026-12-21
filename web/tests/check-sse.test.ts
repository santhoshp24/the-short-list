import { describe, expect, it } from "vitest";
import { createSseParser, encodeEvent } from "@/lib/check/sse";

describe("server-sent events", () => {
  it("round-trips an event", () => {
    const got: [string, unknown][] = [];
    createSseParser((t, d) => got.push([t, d]))(encodeEvent("text", { delta: "a\nb" }));
    expect(got).toEqual([["text", { delta: "a\nb" }]]);
  });
  it("handles an event split across chunks", () => {
    const got: string[] = [];
    const push = createSseParser((t) => got.push(t));
    const raw = encodeEvent("done", { messageId: "x", verdicts: ["False"], sources: [] });
    push(raw.slice(0, 5));
    push(raw.slice(5, 20));
    expect(got).toEqual([]);
    push(raw.slice(20));
    expect(got).toEqual(["done"]);
  });
  it("handles two events in one chunk", () => {
    const got: string[] = [];
    createSseParser((t) => got.push(t))(encodeEvent("meta", { conversationId: "c" }) + encodeEvent("text", { delta: "x" }));
    expect(got).toEqual(["meta", "text"]);
  });
  it("skips malformed events", () => {
    const got: string[] = [];
    createSseParser((t) => got.push(t))("event: text\ndata: {not json\n\n" + encodeEvent("error", { message: "x" }));
    expect(got).toEqual(["error"]);
  });
});
