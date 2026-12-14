import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ICONS, TOPICS } from "@/lib/topics";

/** All tabs visible on wide screens; on phones they swipe sideways with no scroll bar. */
export function TopicTabs({ active }: { active: string | null }) {
  const tabs = [{ slug: null, short: "For you", icon: ICONS.star }, ...TOPICS];
  return (
    <nav aria-label="Topics" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      {tabs.map((t) => {
        const on = t.slug === active;
        return (
          <Link
            key={t.short}
            href={t.slug ? `/topic/${t.slug}` : "/"}
            aria-current={on ? "page" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors ${
              on ? "bg-primary text-white" : "bg-soft text-ink-2 hover:bg-line"
            }`}
          >
            <Icon d={t.icon} size={15} />
            {t.short}
          </Link>
        );
      })}
    </nav>
  );
}
