export const VERDICTS = ["Accurate", "Partly accurate", "Misleading", "False", "Can't verify"] as const;
export type Verdict = (typeof VERDICTS)[number];

const LINE = /^\s*VERDICT:\s*(.+?)\s*$/i;
const norm = (s: string) => s.replace(/[’‘]/g, "'").toLowerCase();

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
    const label = VERDICTS.find((v) => norm(v) === norm(m[1]));
    if (label) verdicts.push(label);
  }
  if (!found) return { verdicts, body: text };
  return { verdicts, body: kept.join("\n").replace(/^\n+/, "").replace(/\n{3,}/g, "\n\n") };
}
