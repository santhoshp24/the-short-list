export type CheckSource = { url: string; title: string; quote?: string };

export const MOSPI_SOURCE: CheckSource = {
  url: "https://esankhyiki.mospi.gov.in/",
  title: "MoSPI eSankhyiki (official statistics API)",
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null;

function httpsUrl(raw: unknown): URL | null {
  if (typeof raw !== "string") return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

/** The sources an answer actually leaned on: its citations, plus MoSPI when the official statistics server was queried. */
export function collectSources(content: unknown[]): CheckSource[] {
  const seen = new Map<string, CheckSource>();
  let usedMospi = false;
  for (const block of content) {
    if (!isObj(block)) continue;
    if (block.type === "mcp_tool_use") usedMospi = true;
    const citations = Array.isArray(block.citations) ? block.citations : [];
    for (const c of citations) {
      if (!isObj(c)) continue;
      const u = httpsUrl(c.url);
      if (!u || seen.has(u.href)) continue;
      const source: CheckSource = { url: u.href, title: typeof c.title === "string" && c.title.trim() ? c.title.trim() : u.hostname };
      if (typeof c.cited_text === "string" && c.cited_text.trim()) source.quote = c.cited_text.trim().slice(0, 150);
      seen.set(u.href, source);
    }
  }
  const out = [...seen.values()];
  if (usedMospi && !seen.has(MOSPI_SOURCE.url)) out.push(MOSPI_SOURCE);
  return out;
}
