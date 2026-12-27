import { BriefStrip } from "@/components/brief/BriefStrip";
import { LeadStory } from "@/components/LeadStory";
import { MostCovered } from "@/components/MostCovered";
import { SectionHeader } from "@/components/SectionHeader";
import { StoryCard } from "@/components/StoryCard";
import { getHomeBrief } from "@/lib/brief/store";
import { buildFrontPage } from "@/lib/frontpage";
import { listMostCovered, listStories } from "@/lib/queries";
import { createServerSupabase, requireUser } from "@/lib/supabase/server";
import { ICONS, TOPICS } from "@/lib/topics";

export default async function Home() {
  await requireUser();
  const now = new Date();
  const [brief, latest, mostCovered, ...perTopic] = await Promise.all([
    createServerSupabase().then((sb) => getHomeBrief(sb, now)),
    listStories(null, undefined, 20),
    listMostCovered(24, 8, now),
    ...TOPICS.map((t) => listStories(t.slug, undefined, 6)),
  ]);
  const page = buildFrontPage(latest, mostCovered, Object.fromEntries(TOPICS.map((t, i) => [t.slug, perTopic[i]])));
  const leadIsMostCovered = Boolean(page.lead && mostCovered[0]?.id === page.lead.id);

  return (
    <>
      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-8 sm:px-8">
        {!page.lead ? (
          <p className="rounded-2xl bg-surface p-8 text-center text-muted ring-1 ring-line">
            No stories yet. The next update runs within two hours.
          </p>
        ) : (
          <div className="flex flex-wrap items-stretch gap-6">
            <div className="min-w-0 flex-[999_1_560px]">
              <LeadStory story={page.lead} now={now} />
            </div>
            <div className="min-w-0 flex-[1_1_320px]">
              <MostCovered stories={page.mostCovered} now={now} startAt={leadIsMostCovered ? 2 : 1} />
            </div>
          </div>
        )}

        {brief && <BriefStrip edition={brief} />}

        {page.latest.length > 0 && (
          <section>
            <SectionHeader title="Latest" icon={ICONS.clock} accent="#EBCB8B" subtitle="Across every topic, newest first" />
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
              {page.latest.map((s) => (
                <StoryCard key={s.id} story={s} now={now} />
              ))}
            </div>
          </section>
        )}

        {page.sections.map(({ topic, stories }) => (
          <section key={topic.slug}>
            <SectionHeader title={topic.label} icon={topic.icon} accent={topic.color} href={`/topic/${topic.slug}`} />
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
              {stories.map((s) => (
                <StoryCard key={s.id} story={s} now={now} />
              ))}
            </div>
          </section>
        ))}
      </main>
    </>
  );
}
