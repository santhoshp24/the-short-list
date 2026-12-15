import { describe, expect, it } from "vitest";
import { buildFrontPage } from "@/lib/frontpage";
import type { StoryRow } from "@/lib/queries";
import { TOPICS } from "@/lib/topics";

const s = (id: string, topic: StoryRow["topic"] = "world", outletCount = 1): StoryRow => ({
  id, topic, headline: `H${id}`, outletCount, lastUpdated: "2026-12-14T10:00:00Z", leadSource: "X", snippet: "", paywalled: false, imageId: null,
});

describe("buildFrontPage", () => {
  it("leads with the most covered story", () => {
    const page = buildFrontPage([s("1"), s("2")], [s("9", "world", 12), s("2", "world", 5)], {});
    expect(page.lead?.id).toBe("9");
  });

  it("falls back to the newest story when nothing is widely covered", () => {
    const page = buildFrontPage([s("1"), s("2")], [], {});
    expect(page.lead?.id).toBe("1");
  });

  it("never shows a story twice across lead, most covered, latest and sections", () => {
    const latest = ["1", "2", "3", "4", "5", "6", "7", "8"].map((id) => s(id));
    const most = [s("9", "world", 12), s("1", "world", 6), s("10", "india", 4)];
    const byTopic = { world: [s("9"), s("1"), s("11"), s("12"), s("13")], india: [s("10"), s("14")] };
    const page = buildFrontPage(latest, most, byTopic);
    const ids = [page.lead!.id, ...page.mostCovered.map((x) => x.id), ...page.latest.map((x) => x.id),
      ...page.sections.flatMap((x) => x.stories.map((y) => y.id))];
    expect(new Set(ids).size).toBe(ids.length);
    expect(page.mostCovered.map((x) => x.id)).toEqual(["1", "10"]);
    expect(page.latest).toHaveLength(6);
    expect(page.sections.find((x) => x.topic.slug === "world")?.stories.map((y) => y.id)).toEqual(["11", "12", "13"]);
  });

  it("skips topics with nothing new to show, in tab order", () => {
    const page = buildFrontPage([], [], { cricket: [s("20", "cricket")], india: [s("21", "india")], world: [] });
    expect(page.sections.map((x) => x.topic.slug)).toEqual(["india", "cricket"]);
  });

  it("handles an empty database", () => {
    const page = buildFrontPage([], [], {});
    expect(page.lead).toBeNull();
    expect(page.sections).toEqual([]);
  });
});

describe("topic short labels", () => {
  it("every topic has a short tab label", () => {
    expect(TOPICS.map((t) => t.short)).toEqual(["World", "India", "Business", "AI & Tech", "Data & BI", "Science", "Cricket", "Culture"]);
  });
});
