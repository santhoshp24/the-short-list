export type CheckEvent = "meta" | "text" | "done" | "error";

export function encodeEvent(type: CheckEvent, data: unknown): string {
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Feeds raw stream text in; calls `onEvent` once per complete event, however the chunks were split. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- event payloads are typed by their consumers
export function createSseParser(onEvent: (type: string, data: any) => void): (chunk: string) => void {
  let buffer = "";
  return (chunk) => {
    buffer += chunk;
    let end: number;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let type = "message";
      const data: string[] = [];
      for (const line of raw.split("\n")) {
        if (line.startsWith("event: ")) type = line.slice(7);
        else if (line.startsWith("data: ")) data.push(line.slice(6));
      }
      try {
        onEvent(type, JSON.parse(data.join("\n")));
      } catch {
        // A malformed event is skipped; the stream carries on.
      }
    }
  };
}
