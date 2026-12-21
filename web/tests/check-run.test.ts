/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles for loosely typed API shapes */
import { describe, expect, it, vi } from "vitest";
import { runCheck, type StreamFn } from "@/lib/check/run";

type Turn = { deltas: string[]; content: unknown[]; stop_reason: string } | Error;

function fakeStream(turns: Turn[]) {
  const calls: any[] = [];
  const fn: StreamFn = (params) => {
    calls.push(structuredClone(params));
    const turn = turns[calls.length - 1];
    let cb: (d: string) => void = () => {};
    return {
      on(_e: "text", f: (d: string) => void) {
        cb = f;
        return this;
      },
      async finalMessage() {
        if (turn instanceof Error) throw turn;
        turn.deltas.forEach((d) => cb(d));
        return { content: turn.content, stop_reason: turn.stop_reason };
      },
    };
  };
  return { fn, calls };
}

const params = { model: "m", tools: [{ type: "web_search_20250305" }], messages: [{ role: "user", content: "GDP grew 8%" }] };

describe("runCheck", () => {
  it("forwards text as it arrives and joins it", async () => {
    const { fn } = fakeStream([{ deltas: ["VERDICT: ", "False"], content: [{ type: "text", text: "VERDICT: False" }], stop_reason: "end_turn" }]);
    const seen: string[] = [];
    const r = await runCheck(fn, params, (d) => seen.push(d));
    expect(seen).toEqual(["VERDICT: ", "False"]);
    expect(r.text).toBe("VERDICT: False");
    expect(r.content).toHaveLength(1);
  });

  it("continues after a pause with the paused answer and the same tools", async () => {
    const paused = [{ type: "server_tool_use", name: "web_search" }, { type: "text", text: "Looking…" }];
    const { fn, calls } = fakeStream([
      { deltas: ["Looking…"], content: paused, stop_reason: "pause_turn" },
      { deltas: [" Done."], content: [{ type: "text", text: " Done." }], stop_reason: "end_turn" },
    ]);
    const r = await runCheck(fn, params, () => {});
    expect(calls).toHaveLength(2);
    expect(calls[1].tools).toEqual(params.tools);
    expect(calls[1].messages).toEqual([...params.messages, { role: "assistant", content: paused }]);
    expect(r.text).toBe("Looking… Done.");
    expect(r.content).toHaveLength(3);
  });

  it("gives up after too many pauses", async () => {
    const pause = { deltas: [], content: [{ type: "text", text: "" }], stop_reason: "pause_turn" };
    const { fn } = fakeStream([pause, pause, pause, pause, pause, pause]);
    await expect(runCheck(fn, params, () => {}, 4)).rejects.toThrow(/too many steps/);
  });

  it("passes on a failed stream", async () => {
    const { fn } = fakeStream([new Error("overloaded")]);
    await expect(runCheck(fn, params, vi.fn())).rejects.toThrow("overloaded");
  });
});
