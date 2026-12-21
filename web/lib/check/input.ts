export const MAX_MESSAGE = 4000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A conversation's title: its first non-blank line, tidied, at most 80 characters. */
export function titleFrom(message: string): string {
  const line = message.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).find(Boolean) ?? "Fact-check";
  return line.length > 80 ? line.slice(0, 79).trimEnd() + "…" : line;
}

export function parseCheckBody(body: unknown): { conversationId: string | null; message: string } | { error: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { error: "Invalid request" };
  const { conversationId, message } = body as Record<string, unknown>;
  if (typeof message !== "string") return { error: "Write a claim to check" };
  const text = message.trim();
  if (!text) return { error: "Write a claim to check" };
  if (text.length > MAX_MESSAGE) return { error: `Keep it under ${MAX_MESSAGE} characters` };
  if (conversationId === undefined || conversationId === null) return { conversationId: null, message: text };
  if (typeof conversationId !== "string" || !UUID.test(conversationId)) return { error: "Invalid conversation" };
  return { conversationId, message: text };
}
