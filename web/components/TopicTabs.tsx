"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { ICONS, TOPICS } from "@/lib/topics";

const TABS = [{ href: "/", short: "For you", icon: ICONS.star }, ...TOPICS.map((t) => ({ href: `/topic/${t.slug}`, short: t.short, icon: t.icon }))];

/** All tabs visible on wide screens; on phones they swipe sideways with no scroll bar. A tapped tab lights up at once. */
export function TopicTabs() {
  const pathname = usePathname();
  const [clicked, setClicked] = useState<string | null>(null);
  useEffect(() => setClicked(null), [pathname]);
  const current = clicked ?? pathname;
  return (
    <nav aria-label="Topics" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      {TABS.map((t) => {
        const on = current === t.href;
        const loading = clicked === t.href && pathname !== t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            onClick={() => setClicked(t.href)}
            aria-current={pathname === t.href ? "page" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium transition active:scale-[0.96] ${
              on ? "bg-primary text-white shadow-sm" : "bg-soft text-ink-2 hover:bg-line"
            }`}
          >
            {loading ? (
              <span aria-hidden="true" className="h-[15px] w-[15px] animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <Icon d={t.icon} size={15} />
            )}
            {t.short}
          </Link>
        );
      })}
    </nav>
  );
}
