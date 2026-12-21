export const VERDICTS = ["Accurate", "Partly accurate", "Misleading", "False", "Can't verify"] as const;
export type Verdict = (typeof VERDICTS)[number];

// A whole line "VERDICT: <label>", tolerating markdown emphasis such as **VERDICT: False** or VERDICT: _False_.
const LINE = /^\s*[*_]*VERDICT:[*_]*\s*(.+?)\s*$/i;
const norm = (s: string) =>
  s
    .replace(/[’‘]/g, "'")
    .replace(/[*_]/g, "")
    .replace(/[.:;!]+$/, "")
    .trim()
    .toLowerCase();
const labelOf = (raw: string): Verdict | null => VERDICTS.find((v) => norm(v) === norm(raw)) ?? null;

/** Pulls the agent's `VERDICT: <label>` lines out of an answer: known labels in order, plus the text without those lines. */
export function parseVerdicts(text: string): { verdicts: Verdict[]; body: string } {
  const verdicts: Verdict[] = [];
  const kept: string[] = [];
  let found = false;
  for (const line of text.split("\n")) {
    const m = LINE.exec(line);
    if (!m) {
      kept.push(line);
      continue;
    }
    found = true;
    const label = labelOf(m[1]);
    if (label) verdicts.push(label);
  }
  if (!found) return { verdicts, body: text };
  return { verdicts, body: kept.join("\n").replace(/^\n+/, "").replace(/\n{3,}/g, "\n\n") };
}

/** Splits an answer at its VERDICT lines, so each verdict's badge can sit above the claim it judges. */
export function splitByVerdicts(text: string): { verdict: Verdict | null; body: string }[] {
  const parts: { verdict: Verdict | null; lines: string[] }[] = [{ verdict: null, lines: [] }];
  for (const line of text.split("\n")) {
    const m = LINE.exec(line);
    if (m) parts.push({ verdict: labelOf(m[1]), lines: [] });
    else parts[parts.length - 1].lines.push(line);
  }
  return parts
    .map((p) => ({ verdict: p.verdict, body: p.lines.join("\n").trim() }))
    .filter((p, i) => i > 0 || p.body || parts.length === 1);
}
