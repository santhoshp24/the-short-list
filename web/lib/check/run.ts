/* eslint-disable @typescript-eslint/no-explicit-any -- the beta request/response shapes are passed through untouched */

export type StreamHandle = {
  on(event: "text", cb: (delta: string) => void): unknown;
  finalMessage(): Promise<{ content: unknown[]; stop_reason: string | null }>;
};
export type StreamFn = (params: any) => StreamHandle;

/**
 * Runs one fact-check turn, streaming text to `onText`. Anthropic runs the search, fetch and MoSPI tools itself; a long
 * run can pause (`pause_turn`), in which case the paused answer is sent back with the same tools to carry on.
 */
export async function runCheck(
  stream: StreamFn,
  params: any,
  onText: (delta: string) => void,
  maxContinuations = 4,
): Promise<{ text: string; content: unknown[] }> {
  let messages = [...params.messages];
  const content: unknown[] = [];
  let text = "";
  for (let step = 0; ; step++) {
    const s = stream({ ...params, messages });
    s.on("text", (d) => {
      text += d;
      onText(d);
    });
    const final = await s.finalMessage();
    content.push(...final.content);
    if (final.stop_reason !== "pause_turn") return { text, content };
    if (step >= maxContinuations) throw new Error("Check took too many steps");
    messages = [...messages, { role: "assistant", content: final.content }];
  }
}
