import Link from "next/link";
import { Icon } from "@/components/Icon";
import { TopicTabs } from "@/components/TopicTabs";
import { ICONS } from "@/lib/topics";
import { todayIST } from "@/lib/time";

export function SiteHeader({ active }: { active: string | null }) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3 sm:px-8">
        <Link href="/" className="flex items-baseline gap-3">
          <span className="font-display text-2xl font-extrabold tracking-tight">
            The Short List<span className="text-yellow">.</span>
          </span>
          <span className="hidden text-sm text-muted sm:inline">{todayIST()}</span>
        </Link>
        <label className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-xl bg-soft px-3 text-muted" title="Search arrives in a later update">
          <Icon d={ICONS.search} size={18} />
          <input
            type="search"
            disabled
            placeholder="Search (coming soon)"
            aria-label="Search, coming soon"
            className="w-full bg-transparent text-base outline-none"
          />
        </label>
        <form action="/auth/signout" method="post">
          <button type="submit" className="h-11 rounded-xl bg-soft px-4 text-sm font-semibold hover:bg-line">
            Sign out
          </button>
        </form>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-8">
        <TopicTabs active={active} />
      </div>
    </header>
  );
}
