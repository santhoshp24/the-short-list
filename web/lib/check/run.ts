/* eslint-disable @typescript-eslint/no-explicit-any -- the beta request/response shapes are passed through untouched */

export type StreamHandle = {
  on(event: "text", cb: (delta: string) => void): unknown;
  on(event: "streamEvent", cb: (event: any) => void): unknown;
  finalMessage(): Promise<{ content: unknown[]; stop_reason: string | null }>;
};
export type StreamFn = (params: any, signal?: AbortSignal) => StreamHandle;

export type CheckResult = { text: string; content: unknown[]; stopReason: string | null };

/**
 * Runs one fact-check turn, streaming text to `onText`. Anthropic runs the search, fetch and MoSPI tools itself; a long
 * run can pause (`pause_turn`), in which case the paused answer is sent back with the same tools to carry on.
 *
 * Text written after a tool call starts on a new paragraph: the API puts nothing between text blocks, so a preamble
 * like "Checking RBI data." would otherwise run straight into the "VERDICT:" line and hide it.
 */
export async function runCheck(
  stream: StreamFn,
  params: any,
  onText: (delta: string) => void,
  { maxContinuations = 4, signal }: { maxContinuations?: number; signal?: AbortSignal } = {},
): Promise<CheckResult> {
  let messages = [...params.messages];
  const content: unknown[] = [];
  let text = "";
  let previousBlock: string | null = null;
  const emit = (d: string) => {
    text += d;
    onText(d);
  };
  for (let step = 0; ; step++) {
    const s = stream({ ...params, messages }, signal);
    s.on("streamEvent", (event: any) => {
      if (event?.type !== "content_block_start") return;
      const type: string = event.content_block?.type ?? "";
      if (type === "text" && previousBlock && previousBlock !== "text" && text) emit("\n\n");
      previousBlock = type;
    });
    s.on("text", emit);
    const final = await s.finalMessage();
    content.push(...final.content);
    if (final.stop_reason !== "pause_turn") return { text, content, stopReason: final.stop_reason };
    if (step >= maxContinuations) throw new Error("Check took too many steps");
    messages = [...messages, { role: "assistant", content: final.content }];
  }
}
