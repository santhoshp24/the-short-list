import Link from "next/link";
import { Icon } from "@/components/Icon";
import type { StoryRow } from "@/lib/queries";
import { ICONS } from "@/lib/topics";
import { timeAgoIST } from "@/lib/time";

export function MostCovered({ stories, now, startAt = 1 }: { stories: StoryRow[]; now: Date; startAt?: number }) {
  return (
    <section className="h-full rounded-3xl bg-[#DCE9EF] p-6" aria-labelledby="most-covered">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-frost" aria-hidden="true">
          <Icon d={ICONS.globe} size={22} />
        </span>
        <div>
          <h2 id="most-covered" className="font-display text-2xl font-extrabold leading-none tracking-tight">Most covered</h2>
          <p className="mt-1 text-[13px] text-ink-2">Last 24 hours · by number of outlets</p>
        </div>
      </div>
      {stories.length === 0 ? (
        <p className="mt-5 text-sm text-ink-2">Nothing has been picked up by several outlets yet today.</p>
      ) : (
        <ol className="mt-3">
          {stories.map((s, i) => (
            <li key={s.id} className="group relative -mx-2 flex gap-4 rounded-xl border-t border-ink/10 px-2 py-3.5 transition hover:bg-white/60 active:scale-[0.99]">
              <span className="w-6 shrink-0 font-display text-3xl font-extrabold leading-none text-primary">{i + startAt}</span>
              <div>
                <Link href={`/story/${s.id}`} className="text-[15px] font-bold leading-snug after:absolute after:inset-0 group-hover:text-primary">
                  {s.headline}
                </Link>
                <p className="mt-1 text-xs text-ink-2">
                  {s.outletCount} outlets · {timeAgoIST(new Date(s.lastUpdated), now)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
