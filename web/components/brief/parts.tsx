import type { Finding, Source } from "@/lib/brief/edition";
import { passLine } from "@/lib/brief/edition";

export const SECTION_LABEL = { fabric: "Power BI and Fabric", wider: "Wider AI engineering" } as const;

export function SourceLinks({ sources, className = "text-primary" }: { sources: Source[]; className?: string }) {
  return sources.map((s) => (
    <a
      key={s.url}
      href={s.url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-8 items-center font-semibold underline underline-offset-2 hover:no-underline ${className}`}
    >
      {s.name}
    </a>
  ));
}

/** How to use it, its limits, and the experiment. */
export function Parts({ finding: f, className }: { finding: Finding; className: string }) {
  const rows = [
    { label: "Use it in your work", text: f.use },
    { label: "Limits", text: f.limits },
    { label: "Try this", text: [f.test.do, f.test.passIf && passLine(f.test.passIf)].filter(Boolean).join(" "), box: true },
  ].filter((r) => r.text);
  return (
    <dl className={className}>
      {rows.map((r) => (
        <div key={r.label} className={r.box ? "rounded-xl bg-green/20 px-4 py-3.5" : ""}>
          <dt className="mb-0.5 text-sm font-bold">{r.label}</dt>
          <dd className="text-sm leading-relaxed text-ink-2">{r.text}</dd>
        </div>
      ))}
    </dl>
  );
}
