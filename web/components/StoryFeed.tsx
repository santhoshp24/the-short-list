import Link from "next/link";
import { StoryCard } from "@/components/StoryCard";
import { encodeCursor } from "@/lib/cursor";
import type { StoryRow } from "@/lib/queries";

/** A grid of story cards. `pageEnd` is the last story of a full page; when set, an "Older stories" link follows. */
export function StoryFeed({ stories, basePath, pageEnd }: { stories: StoryRow[]; basePath: string; pageEnd: StoryRow | null }) {
  const now = new Date();
  return (
    <>
      {stories.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
          {stories.map((s) => (
            <StoryCard key={s.id} story={s} now={now} />
          ))}
        </div>
      )}
      {pageEnd && (
        <div className="flex justify-center">
          <Link
            href={`${basePath}?cursor=${encodeURIComponent(encodeCursor(pageEnd.lastUpdated, pageEnd.id))}`}
            className="inline-flex h-11 items-center rounded-xl bg-surface px-5 font-semibold ring-1 ring-line hover:ring-primary"
          >
            Older stories
          </Link>
        </div>
      )}
    </>
  );
}
