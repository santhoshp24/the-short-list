import { describe, expect, it } from "vitest";
import { TOPICS, topicBySlug } from "@/lib/topics";

describe("topics", () => {
  it("lists the eight topics in order", () => {
    expect(TOPICS.map((t) => t.slug)).toEqual(["world", "india", "business", "ai-tech", "data-bi", "science", "cricket", "culture"]);
  });
  it("finds a topic by slug", () => {
    expect(topicBySlug("ai-tech")?.label).toBe("AI & Tech");
    expect(topicBySlug("world")?.label).toBe("World & Geopolitics");
  });
  it("returns undefined for an unknown slug", () => {
    expect(topicBySlug("nope")).toBeUndefined();
  });
});
