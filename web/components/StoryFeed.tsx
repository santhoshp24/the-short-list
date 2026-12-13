import Link from "next/link";
import { StoryCard } from "@/components/StoryCard";
import { encodeCursor } from "@/lib/cursor";
import { PAGE_SIZE, type StoryRow } from "@/lib/queries";

export function StoryFeed({ stories, basePath }: { stories: StoryRow[]; basePath: string }) {
  const now = new Date();
  if (stories.length === 0) {
    return (
      <p className="rounded-2xl bg-surface p-8 text-center text-muted ring-1 ring-line">
        No stories yet. The next update runs within two hours.
      </p>
    );
  }
  const last = stories[stories.length - 1];
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-4">
        {stories.map((s) => (
          <StoryCard key={s.id} story={s} now={now} />
        ))}
      </div>
      {stories.length === PAGE_SIZE && (
        <div className="mt-8 flex justify-center">
          <Link
            href={`${basePath}?cursor=${encodeURIComponent(encodeCursor(last.lastUpdated, last.id))}`}
            className="inline-flex h-11 items-center rounded-xl bg-surface px-5 font-semibold ring-1 ring-line hover:ring-primary"
          >
            Older stories
          </Link>
        </div>
      )}
    </>
  );
}
