/** Used when the focus box is empty. The weekly job holds the same text (ingest/shortlist/brief/research.py). */
export const DEFAULT_FOCUS =
  "AI agents for Power BI and Microsoft Fabric: MCP for semantic models, LLM-powered data pipelines and data agents. Also the skills needed to build production AI agents. Skip routine product announcements.";

export const FOCUS_MAX = 2000;

/** The text to store: trimmed, one length limit, and empty when it is just the default. */
export function cleanFocus(value: unknown): string {
  const text = String(value ?? "").replace(/\r\n/g, "\n").trim().slice(0, FOCUS_MAX);
  return text === DEFAULT_FOCUS ? "" : text;
}
