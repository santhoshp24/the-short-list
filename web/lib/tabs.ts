import { ICONS, TOPICS } from "@/lib/topics";

export type Tab = { href: string; short: string; icon: string };

/** The tab row: For you, your Economist subscription, the weekly AI Brief, then the topics. */
export const TABS: Tab[] = [
  { href: "/", short: "For you", icon: ICONS.star },
  { href: "/economist", short: "The Economist", icon: ICONS.news },
  { href: "/brief", short: "AI Brief", icon: ICONS.bulb },
  ...TOPICS.map((t) => ({ href: `/topic/${t.slug}`, short: t.short, icon: t.icon })),
];
