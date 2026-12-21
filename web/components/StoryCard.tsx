import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StoryImage } from "@/components/StoryImage";
import { TopicTag } from "@/components/TopicTag";
import type { StoryRow } from "@/lib/queries";
import { ICONS, topicBySlug } from "@/lib/topics";
import { timeAgoIST } from "@/lib/time";

export function StoryCard({ story, now }: { story: StoryRow; now: Date }) {
  const color = topicBySlug(story.topic)?.color ?? "#D8DEE9";
  const others = story.outletCount - 1;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl bg-surface shadow-sm ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-md hover:ring-primary-2 active:translate-y-0 active:scale-[0.99]">
      <div className="relative">
        <StoryImage imageId={story.imageId} topic={story.topic} className="aspect-video w-full transition duration-300 group-hover:scale-[1.02]" />
        <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: color }} />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <TopicTag topic={story.topic} />
          {story.paywalled && (
            <span className="rounded-full bg-yellow px-2 py-0.5 text-[11px] font-bold text-ink">Subscriber</span>
          )}
        </div>
        <h2 className="font-display text-xl font-bold leading-snug">
          <Link href={`/story/${story.id}`} className="after:absolute after:inset-0 group-hover:text-primary">
            {story.headline}
          </Link>
        </h2>
        {story.snippet && <p className="line-clamp-3 text-sm leading-relaxed text-ink-2">{story.snippet}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
          <span>
            {story.leadSource}
            {others > 0 ? ` and ${others} more` : ""}
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon d={ICONS.clock} size={14} />
            {timeAgoIST(new Date(story.lastUpdated), now)}
          </span>
          <Link
            href={`/check?story=${story.id}`}
            className="relative z-10 ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg bg-soft px-2.5 text-[12px] font-semibold text-ink transition hover:bg-green/50 active:scale-[0.97]"
          >
            <Icon d={ICONS.target} size={13} />
            Check claims
          </Link>
        </div>
      </div>
    </article>
  );
}
