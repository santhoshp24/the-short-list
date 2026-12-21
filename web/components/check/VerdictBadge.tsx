import type { Verdict } from "@/lib/check/verdict";

const COLORS: Record<Verdict, string> = {
  Accurate: "#A3BE8C",
  "Partly accurate": "#8FBCBB",
  Misleading: "#EBCB8B",
  False: "#D9959B",
  "Can't verify": "#D8DEE9",
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold text-ink"
      style={{ background: COLORS[verdict] }}
    >
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink/60" />
      {verdict}
    </span>
  );
}
