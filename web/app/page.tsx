import { SiteHeader } from "@/components/SiteHeader";
import { StoryFeed } from "@/components/StoryFeed";
import { listStories } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";

export default async function Home({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  await requireUser();
  const { cursor } = await searchParams;
  const stories = await listStories(null, cursor);
  return (
    <>
      <SiteHeader active={null} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Latest</h1>
        <p className="mb-6 mt-2 text-muted">Every topic, newest first. Updated every two hours.</p>
        <StoryFeed stories={stories} basePath="/" />
      </main>
    </>
  );
}
