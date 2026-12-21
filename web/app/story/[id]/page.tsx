import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { StoryImage } from "@/components/StoryImage";
import { TopicTag } from "@/components/TopicTag";
import { getStory } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { ICONS } from "@/lib/topics";
import { timeAgoIST } from "@/lib/time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StoryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const story = await getStory(id);
  if (!story) notFound();
  const now = new Date();
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
            <Icon d={ICONS.back} size={18} />
            Back
          </Link>
          <span className="font-display text-xl font-extrabold">
            The Short List<span className="text-yellow">.</span>
          </span>
        </div>
      </header>
      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
          <TopicTag topic={story.topic} />
          <span>
            {story.outletCount} {story.outletCount === 1 ? "outlet" : "outlets"} · first seen {timeAgoIST(new Date(story.firstSeen), now)} ·
            updated {timeAgoIST(new Date(story.lastUpdated), now)}
          </span>
        </div>
        <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">{story.headline}</h1>
        <Link
          href={`/check?story=${story.id}`}
          className="inline-flex h-11 w-fit items-center gap-2 rounded-xl bg-green/40 px-4 text-sm font-semibold transition hover:bg-green/60 active:scale-[0.97]"
        >
          <Icon d={ICONS.target} size={16} />
          Check claims in this story
        </Link>
        {story.imageId && (
          <StoryImage imageId={story.imageId} topic={story.topic} priority className="aspect-video w-full rounded-3xl ring-1 ring-line" />
        )}
        <section className="rounded-3xl bg-surface p-6 ring-1 ring-line">
          <h2 className="flex items-center gap-3 font-display text-2xl font-extrabold">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-teal">
              <Icon d={ICONS.news} size={18} />
            </span>
            Full coverage
          </h2>
          <ul className="mt-4">
            {story.articles.map((a) => (
              <li key={a.id} className="border-t border-soft py-4">
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  <span className="font-bold">{a.source}</span>
                  {a.paywalled && <span className="rounded-full bg-yellow px-2 py-0.5 text-[11px] font-bold">Subscriber</span>}
                  <span className="text-muted">{timeAgoIST(new Date(a.publishedAt), now)}</span>
                </div>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 block text-base font-medium leading-snug hover:text-primary"
                >
                  {a.headline}
                </a>
                {a.snippet && <p className="mt-1 text-sm text-ink-2">{a.snippet}</p>}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
