import { Parts, SECTION_LABEL, SourceLinks } from "@/components/brief/parts";
import { type Bar, type Finding, dayLabel } from "@/lib/brief/edition";

function Bars({ bars }: { bars: [Bar, Bar] }) {
  const max = Math.max(bars[0].value, bars[1].value);
  return (
    <dl className="relative mt-6 grid max-w-xl gap-2 text-sm">
      {bars.map((b, i) => (
        <div key={b.label} className="grid grid-cols-[6.5rem_1fr] items-center gap-3">
          <dt className="break-words">{b.label}</dt>
          <dd className="flex items-center gap-2.5 font-bold">
            <span
              aria-hidden="true"
              className={`h-7 min-w-1 shrink rounded-lg ${i === 1 ? "bg-yellow" : "bg-white/30"}`}
              style={{ width: `${(b.value / max) * 70}%` }}
            />
            <span className="whitespace-nowrap">{b.text}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function BriefLead({ finding: f, now }: { finding: Finding; now: Date }) {
  return (
    <article id="finding-1" className="scroll-mt-48 overflow-hidden rounded-3xl bg-surface shadow-sm ring-1 ring-line">
      <div className="relative overflow-hidden bg-primary p-7 text-white sm:p-9">
        <span aria-hidden="true" className="absolute -right-16 -top-16 h-60 w-60 rounded-full bg-primary-2" />
        <div className="relative flex flex-wrap items-center gap-2.5 text-sm">
          <span className="rounded-full bg-teal px-3 py-1 text-xs font-bold text-ink">{SECTION_LABEL[f.section]}</span>
          <span>{["Top finding", f.kind, dayLabel(f.published, now)].filter(Boolean).join(" · ")}</span>
        </div>
        <h3 className="relative mt-4 max-w-2xl font-display text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-4xl">{f.title}</h3>
        <p className="relative mt-3.5 max-w-[60ch] leading-relaxed">{f.summary}</p>
        {f.bars ? (
          <Bars bars={f.bars} />
        ) : (
          f.figure && (
            <p className="relative mt-6 flex max-w-xl flex-wrap items-center gap-x-4 gap-y-1">
              <strong className="font-display text-4xl font-extrabold tracking-tight text-yellow">{f.figure.value}</strong>
              <span className="min-w-40 flex-1 text-sm">{f.figure.caption}</span>
            </p>
          )
        )}
      </div>
      <Parts finding={f} className="grid gap-5 px-7 pb-2 pt-6 sm:px-9 xl:grid-cols-3" />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-7 pb-5 pt-3 text-sm sm:px-9">
        <SourceLinks sources={f.sources} />
      </div>
    </article>
  );
}
