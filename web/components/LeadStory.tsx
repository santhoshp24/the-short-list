import Link from "next/link";
import { Icon } from "@/components/Icon";
import type { StoryRow } from "@/lib/queries";
import { ICONS, topicBySlug } from "@/lib/topics";
import { timeAgoIST } from "@/lib/time";

export function LeadStory({ story, now }: { story: StoryRow; now: Date }) {
  const topic = topicBySlug(story.topic);
  return (
    <Link
      href={`/story/${story.id}`}
      className="group relative flex h-full flex-col transition hover:shadow-lg active:scale-[0.99] gap-5 overflow-hidden rounded-3xl bg-primary p-7 text-white shadow-sm sm:p-9"
    >
      <span aria-hidden="true" className="absolute -right-16 -top-16 h-60 w-60 rounded-full bg-primary-2" />
      <span aria-hidden="true" className="absolute right-12 top-10 hidden h-8 w-8 rounded-full bg-yellow sm:block" />
      <div className="relative flex flex-wrap items-center gap-2 text-sm">
        {topic && (
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-ink" style={{ background: topic.color }}>
            <Icon d={topic.icon} size={13} />
            {topic.label}
          </span>
        )}
        <span className="text-white/85">Lead story · {timeAgoIST(new Date(story.lastUpdated), now)}</span>
      </div>
      <h2 className="relative max-w-2xl font-display text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-[40px]">
        {story.headline}
      </h2>
      {story.snippet && <p className="relative max-w-2xl text-base leading-relaxed text-white/90">{story.snippet}</p>}
      <div className="relative mt-auto flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-sm text-white/90">
          <Icon d={ICONS.news} size={16} />
          {story.outletCount > 1 ? `${story.outletCount} outlets covering this` : story.leadSource}
        </span>
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold group-hover:bg-white/25">
          Open full coverage
          <Icon d={ICONS.arrow} size={15} />
        </span>
      </div>
    </Link>
  );
}
