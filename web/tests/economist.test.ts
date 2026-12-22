import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { method: string; args: unknown[] }[] = [];
function chain(): unknown {
  const target = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === "then") return (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
        return (...args: unknown[]) => {
          calls.push({ method: prop, args });
          return target;
        };
      },
    },
  );
  return target;
}
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: vi.fn(async () => ({ from: () => chain() })) }));

beforeEach(() => {
  calls.length = 0;
});

describe("listStories by source", () => {
  it("keeps only stories with an article from that source, and shows that source's article", async () => {
    const { listStories, ECONOMIST } = await import("@/lib/queries");
    await listStories(null, undefined, 30, { source: ECONOMIST });
    const select = calls.find((c) => c.method === "select")?.args[0] as string;
    expect(select).toContain("articles!inner(");
    expect(select).toContain("sources!inner(");
    expect(calls).toContainEqual({ method: "eq", args: ["articles.sources.name", "The Economist"] });
    expect(calls.some((c) => c.method === "eq" && c.args[0] === "topic")).toBe(false);
  });

  it("leaves ordinary topic lists unfiltered by source", async () => {
    const { listStories } = await import("@/lib/queries");
    await listStories("world");
    const select = calls.find((c) => c.method === "select")?.args[0] as string;
    expect(select).not.toContain("!inner");
    expect(calls).toContainEqual({ method: "eq", args: ["topic", "world"] });
  });
});

describe("tabs", () => {
  it("puts The Economist right after For you", async () => {
    const { TABS } = await import("@/lib/tabs");
    expect(TABS.slice(0, 2).map((t) => [t.href, t.short])).toEqual([
      ["/", "For you"],
      ["/economist", "The Economist"],
    ]);
  });
});
