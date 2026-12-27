import { notFound } from "next/navigation";
import { updateFocus } from "@/app/(site)/brief/actions";
import { BriefEdition, PastEditions, weekMessage } from "@/components/brief/BriefEdition";
import { FocusBox } from "@/components/brief/FocusBox";
import { SectionHeader } from "@/components/SectionHeader";
import { dayLabel } from "@/lib/brief/edition";
import { getBriefPage, getFocus } from "@/lib/brief/store";
import { createServerSupabase, requireUser } from "@/lib/supabase/server";
import { ICONS } from "@/lib/topics";

/** The weekly edition the app researches and writes itself. The job in ingest/shortlist/brief stores it; this page only reads. */
export default async function BriefPage({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  const user = await requireUser();
  const { edition: day } = await searchParams;
  const now = new Date();
  const sb = await createServerSupabase();
  const [page, focus] = await Promise.all([getBriefPage(sb, day ?? null, now), getFocus(sb, user.id)]);
  if (!page) notFound();
  const { edition, days, week } = page;
  const count = edition?.findings.length ?? 0;
  const message = day ? null : weekMessage(week);
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-8">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-x-4">
          <SectionHeader
            title="AI Brief"
            icon={ICONS.bulb}
            accent="#88C0D0"
            subtitle={edition ? `Edition of ${dayLabel(edition.day, now)} · ${count} ${count === 1 ? "finding" : "findings"}` : "Written by the app every Friday"}
          />
          <PastEditions days={days} shown={edition?.day ?? null} now={now} />
        </div>
        {message && <p className="rounded-2xl bg-surface px-6 py-4 text-ink-2 ring-1 ring-line">{message}</p>}
      </div>
      {edition && <BriefEdition edition={edition} now={now} />}
      <FocusBox focus={focus} action={updateFocus} />
    </main>
  );
}
