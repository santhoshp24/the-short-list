import Link from "next/link";
import { BriefAside } from "@/components/brief/BriefAside";
import { BriefCard } from "@/components/brief/BriefCard";
import { BriefLead } from "@/components/brief/BriefLead";
import { SECTION_LABEL } from "@/components/brief/parts";
import { SectionHeader } from "@/components/SectionHeader";
import type { WeekStatus } from "@/lib/brief/store";
import { type Edition, dayLabel } from "@/lib/brief/edition";
import { ICONS } from "@/lib/topics";

const FEW = 3;

export function weekMessage(week: WeekStatus): string | null {
  if (week === "failed") return "This week's edition failed three times, so the app has stopped trying. To try again, open the repository's Actions page on GitHub and run “AI Brief”.";
  if (week === "not-set-up") return "The AI Brief isn't set up yet. Run the database script supabase/migrations/0003_ai_brief.sql in Supabase, as the README describes in section 7.";
  if (week === "waiting") return "This week's edition isn't here yet. It is due after 8:00 on Friday, India time, and can arrive a few hours late.";
  return null;
}

export function PastEditions({ days, shown, now }: { days: string[]; shown: string | null; now: Date }) {
  if (days.length < 2) return null;
  return (
    <details key={shown} className="relative">
      <summary className="inline-flex h-11 cursor-pointer list-none items-center rounded-xl bg-soft px-4 text-sm font-semibold ring-1 ring-line transition hover:bg-line [&::-webkit-details-marker]:hidden">
        Past editions
      </summary>
      <ul className="absolute right-0 z-10 mt-2 max-h-80 w-56 overflow-y-auto rounded-2xl bg-surface p-2 shadow-lg ring-1 ring-line max-sm:left-0 max-sm:right-auto">
        {days.map((d) => (
          <li key={d}>
            <Link
              href={`/brief?edition=${d}`}
              aria-current={d === shown ? "page" : undefined}
              className={`flex min-h-10 items-center rounded-lg px-3 text-sm font-medium hover:bg-soft ${d === shown ? "bg-soft font-bold" : ""}`}
            >
              {dayLabel(d, now)}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function BriefEdition({ edition, now }: { edition: Edition; now: Date }) {
  const ranked = edition.findings.map((f, i) => ({ f, rank: i + 1 }));
  const [lead, ...rest] = ranked;
  const sections = [
    { key: "fabric", icon: ICONS.bars, accent: "#8FBCBB", subtitle: undefined },
    { key: "wider", icon: ICONS.chip, accent: "#C4A6BE", subtitle: "At most three, picked for skills that carry over" },
  ] as const;
  return (
    <>
      {edition.findings.length < FEW && (
        <p className="rounded-2xl bg-surface px-6 py-4 text-ink-2 ring-1 ring-line">
          {lead ? "A short edition: little else published in the last four weeks met the bar." : "Nothing published in the last four weeks met the bar this time, so this edition has no findings."}
        </p>
      )}
      {(lead || edition.notice) && (
        <div className={lead ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]" : ""}>
          {lead && <BriefLead finding={lead.f} now={now} />}
          <BriefAside edition={edition} />
        </div>
      )}
      {sections.map((s) => {
        const items = rest.filter((x) => x.f.section === s.key);
        return items.length ? (
          <section key={s.key}>
            <SectionHeader title={SECTION_LABEL[s.key]} icon={s.icon} accent={s.accent} subtitle={s.subtitle} />
            <div className="grid gap-5 md:grid-cols-2">
              {items.map((x) => (
                <BriefCard key={x.rank} finding={x.f} rank={x.rank} now={now} />
              ))}
            </div>
          </section>
        ) : null;
      })}
    </>
  );
}
