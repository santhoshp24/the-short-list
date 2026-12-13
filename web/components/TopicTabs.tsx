import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ICONS, TOPICS } from "@/lib/topics";

export function TopicTabs({ active }: { active: string | null }) {
  const tabs = [{ slug: null, label: "For you", icon: ICONS.star }, ...TOPICS];
  return (
    <nav aria-label="Topics" className="flex gap-2 overflow-x-auto pb-1">
      {tabs.map((t) => {
        const on = t.slug === active;
        return (
          <Link
            key={t.label}
            href={t.slug ? `/topic/${t.slug}` : "/"}
            aria-current={on ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium ${
              on ? "bg-primary text-white" : "bg-soft text-ink-2 hover:bg-line"
            }`}
          >
            <Icon d={t.icon} size={15} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
