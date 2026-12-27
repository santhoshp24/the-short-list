import { SourceLinks } from "@/components/brief/parts";
import type { Edition } from "@/lib/brief/edition";

/** The numbered list of findings, and the dated change that needs action if there is one. */
export function BriefAside({ edition }: { edition: Edition }) {
  const n = edition.notice;
  return (
    <aside className="self-start rounded-3xl bg-frost/25 p-6">
      <h3 className="mb-2 font-display text-[22px] font-extrabold tracking-tight">In this edition</h3>
      <ol>
        {edition.findings.map((f, i) => (
          <li key={i} className="border-t border-ink/10">
            <a href={`#finding-${i + 1}`} className="flex gap-3.5 py-3 font-semibold leading-snug hover:text-primary">
              <span className="w-5 shrink-0 font-display text-[26px] font-extrabold leading-none text-primary">{i + 1}</span>
              {f.title}
            </a>
          </li>
        ))}
      </ol>
      {n && (
        <div className="mt-3 rounded-2xl bg-yellow p-4 text-sm leading-relaxed">
          <h4 className="font-display text-lg font-extrabold leading-tight">{n.when}</h4>
          <p className="mt-1">{n.text}</p>
          <p className="flex flex-wrap gap-x-4">
            <SourceLinks sources={n.sources} className="text-ink" />
          </p>
        </div>
      )}
    </aside>
  );
}
