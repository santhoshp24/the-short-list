import { Parts, SourceLinks } from "@/components/brief/parts";
import { type Finding, dayLabel } from "@/lib/brief/edition";

const BANDS = ["bg-rose", "bg-teal", "bg-lilac", "bg-yellow", "bg-orange", "bg-frost"];

export function BriefCard({ finding: f, rank, now }: { finding: Finding; rank: number; now: Date }) {
  return (
    <article id={`finding-${rank}`} className="flex scroll-mt-48 flex-col overflow-hidden rounded-2xl bg-surface shadow-sm ring-1 ring-line">
      {f.figure ? (
        <p className={`flex min-h-24 flex-wrap items-center gap-x-4 gap-y-1 px-6 py-4 ${BANDS[(rank - 2) % BANDS.length]}`}>
          <strong className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{f.figure.value}</strong>
          <span className="min-w-40 flex-1 text-sm leading-snug">{f.figure.caption}</span>
        </p>
      ) : (
        <span aria-hidden="true" className={`h-3 ${BANDS[(rank - 2) % BANDS.length]}`} />
      )}
      <div className="flex flex-1 flex-col gap-3.5 px-6 pb-4 pt-5">
        <h3 className="font-display text-[22px] font-extrabold leading-tight tracking-tight">{f.title}</h3>
        <p className="leading-relaxed text-ink-2">{f.summary}</p>
        <Parts finding={f} className="grid gap-3.5" />
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
          <SourceLinks sources={f.sources} />
          <span>{[f.kind, dayLabel(f.published, now)].filter(Boolean).join(", ")}</span>
        </div>
      </div>
    </article>
  );
}
