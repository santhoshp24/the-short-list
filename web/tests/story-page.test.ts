import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ requireUser: vi.fn().mockResolvedValue({ id: "u" }) }));
vi.mock("@/lib/queries", () => ({ getStory: vi.fn().mockResolvedValue(null) }));

describe("story page", () => {
  it("returns 404 for an unknown story", async () => {
    const { default: StoryPage } = await import("@/app/story/[id]/page");
    await expect(StoryPage({ params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000000" }) })).rejects.toThrow(
      /NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/,
    );
  });

  it("returns 404 for an id that is not a uuid, without querying", async () => {
    const queries = await import("@/lib/queries");
    const { default: StoryPage } = await import("@/app/story/[id]/page");
    vi.mocked(queries.getStory).mockClear();
    await expect(StoryPage({ params: Promise.resolve({ id: "not-a-uuid" }) })).rejects.toThrow(/404|NOT_FOUND/);
    expect(queries.getStory).not.toHaveBeenCalled();
  });
});
