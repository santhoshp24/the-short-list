import type { StoryRow } from "@/lib/queries";
import { TOPICS, type Topic, type TopicSlug } from "@/lib/topics";

export type FrontPage = {
  lead: StoryRow | null;
  mostCovered: StoryRow[];
  latest: StoryRow[];
  sections: { topic: Topic; stories: StoryRow[] }[];
};

export const MOST_COVERED_SHOWN = 5;
export const LATEST_SHOWN = 6;
export const SECTION_SHOWN = 3;

/** Arrange the home page: lead story, most covered, latest, then one row per topic. No story appears twice. */
export function buildFrontPage(
  latest: StoryRow[],
  mostCovered: StoryRow[],
  byTopic: Partial<Record<TopicSlug, StoryRow[]>>,
): FrontPage {
  const used = new Set<string>();
  const take = (list: StoryRow[], n: number) => {
    const out: StoryRow[] = [];
    for (const s of list) {
      if (out.length === n) break;
      if (!used.has(s.id)) {
        used.add(s.id);
        out.push(s);
      }
    }
    return out;
  };
  const lead = take(mostCovered.length ? mostCovered : latest, 1)[0] ?? null;
  return {
    lead,
    mostCovered: take(mostCovered, MOST_COVERED_SHOWN),
    latest: take(latest, LATEST_SHOWN),
    sections: TOPICS.map((topic) => ({ topic, stories: take(byTopic[topic.slug] ?? [], SECTION_SHOWN) })).filter(
      (x) => x.stories.length > 0,
    ),
  };
}
