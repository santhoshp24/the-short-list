import { notFound } from "next/navigation";
import { LeadStory } from "@/components/LeadStory";
import { SectionHeader } from "@/components/SectionHeader";
import { SiteHeader } from "@/components/SiteHeader";
import { StoryFeed } from "@/components/StoryFeed";
import { PAGE_SIZE, listStories } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { topicBySlug } from "@/lib/topics";

export default async function TopicPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cursor?: string }>;
}) {
  await requireUser();
  const { slug } = await params;
  const topic = topicBySlug(slug);
  if (!topic) notFound();
  const { cursor } = await searchParams;
  const stories = await listStories(topic.slug, cursor);
  const now = new Date();
  const lead = cursor ? null : (stories[0] ?? null);
  const rest = cursor ? stories : stories.slice(1);
  return (
    <>
      <SiteHeader active={topic.slug} />
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-8">
        <SectionHeader title={topic.label} icon={topic.icon} accent={topic.color} subtitle="Newest first" />
        {stories.length === 0 && (
          <p className="rounded-2xl bg-surface p-8 text-center text-muted ring-1 ring-line">
            No stories here yet. The next update runs within two hours.
          </p>
        )}
        {lead && <LeadStory story={lead} now={now} />}
        <StoryFeed
          stories={rest}
          basePath={`/topic/${topic.slug}`}
          pageEnd={stories.length === PAGE_SIZE ? stories[stories.length - 1] : null}
        />
      </main>
    </>
  );
}
