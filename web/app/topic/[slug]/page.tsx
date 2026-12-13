import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { StoryFeed } from "@/components/StoryFeed";
import { listStories } from "@/lib/queries";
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
  return (
    <>
      <SiteHeader active={topic.slug} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <h1 className="mb-6 font-display text-4xl font-extrabold tracking-tight">{topic.label}</h1>
        <StoryFeed stories={stories} basePath={`/topic/${topic.slug}`} />
      </main>
    </>
  );
}
