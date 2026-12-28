export type TopicSlug = "world" | "india" | "business" | "ai-tech" | "data-bi" | "science" | "cricket" | "culture";

export type Topic = { slug: TopicSlug; label: string; short: string; color: string; icon: string };

/** Icon paths are 24x24 strokes, the same set as the approved mockup. */
export const ICONS = {
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  globe: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
  flag: "M5 21V4h11l-2 4 2 4H5",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  chip: "M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM10 10h4v4h-4zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4",
  bars: "M4 20V11M10 20V5M16 20v-6M2 20h20",
  flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3",
  ball: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM7 5c3 4 3 10 0 14M17 5c-3 4-3 10 0 14",
  book: "M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM19 19v2H6",
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2",
  news: "M4 4h13v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2zM17 8h3v10a2 2 0 0 1-4 0M8 8h5M8 12h5M8 16h3",
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM20 20l-4-4",
  back: "M15 6l-6 6 6 6",
  target: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM12 11a1 1 0 1 0 0 2a1 1 0 1 0 0-2z",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z",
  arrow: "M5 12h14M13 6l6 6-6 6",
} as const;

export const TOPICS: Topic[] = [
  { slug: "world", short: "World", label: "World & Geopolitics", color: "#D9959B", icon: ICONS.globe },
  { slug: "india", short: "India", label: "India", color: "#EBCB8B", icon: ICONS.flag },
  { slug: "business", short: "Business", label: "Business & Economy", color: "#DBA28A", icon: ICONS.trend },
  { slug: "ai-tech", short: "AI & Tech", label: "AI & Tech", color: "#88C0D0", icon: ICONS.chip },
  { slug: "data-bi", short: "Data & BI", label: "Data & BI", color: "#8FBCBB", icon: ICONS.bars },
  { slug: "science", short: "Science", label: "Science", color: "#C4A6BE", icon: ICONS.flask },
  { slug: "cricket", short: "Cricket", label: "Cricket & Sports", color: "#A3BE8C", icon: ICONS.ball },
  { slug: "culture", short: "Culture", label: "Culture", color: "#D4C4B0", icon: ICONS.book },
];

export function topicBySlug(slug: string): Topic | undefined {
  return TOPICS.find((t) => t.slug === slug);
}
