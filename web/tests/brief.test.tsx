import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BriefEdition, PastEditions, weekMessage } from "@/components/brief/BriefEdition";
import { BriefStrip } from "@/components/brief/BriefStrip";
import { FocusBox } from "@/components/brief/FocusBox";
import { dayLabel, editionDay, isNewOnHome, parseEdition, passLine } from "@/lib/brief/edition";
import { DEFAULT_FOCUS, FOCUS_MAX, cleanFocus } from "@/lib/brief/focus";
import { getBriefPage, getHomeBrief } from "@/lib/brief/store";
import { TABS } from "@/lib/tabs";

const upsert = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  requireUser: async () => ({ id: "user-1" }),
  createServerSupabase: async () => ({ from: () => ({ upsert }) }),
}));

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const NOW = new Date("2027-01-01T04:00:00Z");
const raw = (title: string, section = "fabric", extra = {}) => ({
  section,
  title,
  kind: "arXiv preprint",
  published: "2026-12-17",
  summary: "What happened.",
  use: "How to use it.",
  limits: "One test.",
  test: { do: "Ask 15 questions.", pass_if: "3 more are right." },
  figure: { value: "15%", caption: "reached expert quality" },
  bars: null,
  sources: [{ name: `Source of ${title}`, url: `https://example.com/${title}` }],
  ...extra,
});
const edition = (...findings: unknown[]) => parseEdition("2027-01-01", { findings, notice: null });

describe("week rules, the same as the weekly job", () => {
  it.each([
    ["2027-01-01T02:29:00Z", "2026-12-25"],
    ["2027-01-01T02:30:00Z", "2027-01-01"],
    ["2027-01-03T12:00:00Z", "2027-01-01"],
    ["2027-01-08T02:00:00Z", "2027-01-01"],
  ])("%s belongs to %s", (now, day) => expect(editionDay(new Date(now))).toBe(day));

  it("shows on the home page from Friday to Sunday, India time", () => {
    expect(isNewOnHome("2027-01-01", new Date("2027-01-01T03:00:00Z"))).toBe(true);
    expect(isNewOnHome("2027-01-01", new Date("2027-01-03T18:29:00Z"))).toBe(true);
    expect(isNewOnHome("2027-01-01", new Date("2027-01-03T18:30:00Z"))).toBe(false);
  });

  it("adds the year only to another year's date", () => {
    expect(dayLabel("2027-01-01", NOW)).toBe("1 January");
    expect(dayLabel("2026-12-17", NOW)).toBe("17 December 2026");
    expect(dayLabel("soon", NOW)).toBe("");
  });
});

describe("parseEdition", () => {
  it("opens an edition with missing or odd fields", () => {
    for (const bad of [null, 3, {}, { findings: "x" }, { findings: [null, {}, { title: "Only a title" }] }]) {
      expect(() => html(<BriefEdition edition={parseEdition("2027-01-01", bad)} now={NOW} />)).not.toThrow();
    }
    expect(edition(null, { title: "Only a title" }).findings).toHaveLength(1);
  });
  it("keeps only https links", () => {
    const sources = [{ name: "a", url: "javascript:alert(1)" }, { name: "b", url: "http://b.com" }, { name: "c", url: "https://c.com" }];
    expect(edition(raw("t", "fabric", { sources })).findings[0].sources).toEqual([{ name: "c", url: "https://c.com" }]);
  });
  it("writes the pass mark once and with one full stop", () => {
    expect(passLine("It passes if all match.")).toBe("It passes if all match.");
    expect(passLine("all match")).toBe("It passes if all match.");
  });
});

describe("BriefEdition", () => {
  const full = edition(raw("One"), raw("Two", "wider"), raw("Three"));
  it("puts the top finding first and keeps the ranking numbers across sections", () => {
    const out = html(<BriefEdition edition={full} now={NOW} />);
    expect(out).toContain("Top finding");
    expect(out).toMatch(/id="finding-3"[\s\S]*Three[\s\S]*id="finding-2"[\s\S]*Two/);
    for (const n of [1, 2, 3]) expect(out).toContain(`href="#finding-${n}"`);
    expect(out).not.toContain("A short edition");
  });
  it("opens sources safely in a new tab and shows text from the job as text", () => {
    const out = html(<BriefEdition edition={edition(raw("<script>x</script>"))} now={NOW} />);
    expect(out).toContain('target="_blank" rel="noopener noreferrer"');
    expect(out).not.toContain("<script>");
  });
  it("says when an edition is short or empty", () => {
    expect(html(<BriefEdition edition={edition(raw("One"))} now={NOW} />)).toContain("A short edition");
    expect(html(<BriefEdition edition={edition()} now={NOW} />)).toContain("no findings");
  });
  it("shows both bar values, and a dated change", () => {
    const bars = [{ label: "Before", value: 13.7, text: "13.7 s" }, { label: "After", value: 1.8, text: "1.8 s" }];
    const notice = { when: "Mid January", text: "The setting turns on.", sources: [] };
    const out = html(<BriefEdition edition={parseEdition("2027-01-01", { findings: [raw("One", "fabric", { bars })], notice })} now={NOW} />);
    for (const t of ["13.7 s", "1.8 s", "width:70%", "Mid January"]) expect(out).toContain(t);
  });
});

describe("around the edition", () => {
  it("has a tab after The Economist", () => expect(TABS[2]).toMatchObject({ href: "/brief", short: "AI Brief" }));
  it("explains a missing edition", () => {
    expect(weekMessage("ready")).toBeNull();
    expect(weekMessage("failed")).toContain("failed three times");
    expect(weekMessage("not-set-up")).toContain("0003_ai_brief.sql");
  });
  it("lists past editions only when there are some", () => {
    expect(html(<PastEditions days={["2027-01-01"]} shown="2027-01-01" now={NOW} />)).toBe("");
    expect(html(<PastEditions days={["2027-01-08", "2027-01-01"]} shown="2027-01-08" now={NOW} />)).toContain("/brief?edition=2027-01-01");
  });
  it("counts the other findings on the home page", () => {
    expect(html(<BriefStrip edition={edition(raw("One"), raw("Two"))} />)).toContain("Plus 1 more finding on");
    expect(html(<BriefStrip edition={edition(raw("One"))} />)).not.toContain("Plus");
  });
});

/** Answers each table read with the next prepared result. */
function fakeDb(...results: { data?: unknown; error?: { code: string } | null }[]) {
  const query = () => {
    const result = { data: null, error: null, ...results.shift() };
    const q: Record<string, unknown> = { then: (ok: (r: unknown) => unknown) => Promise.resolve(result).then(ok) };
    for (const m of ["select", "eq", "order", "limit", "maybeSingle"]) q[m] = () => q;
    return q;
  };
  return { from: query } as never;
}

describe("reading editions", () => {
  const days = { data: [{ edition_day: "2026-12-25" }, { edition_day: "2026-12-18" }] };
  it("shows the newest edition while this week's is missing", async () => {
    const page = await getBriefPage(fakeDb(days, { data: null }, { data: { edition: { findings: [raw("One")] } } }), null, NOW);
    expect(page).toMatchObject({ edition: { day: "2026-12-25" }, week: "waiting" });
  });
  it("says failed only after three attempts", async () => {
    for (const [attempts, week] of [[2, "waiting"], [3, "failed"]] as const) {
      const page = await getBriefPage(fakeDb({ data: [] }, { data: { status: "pending", attempts } }), null, NOW);
      expect(page).toEqual({ edition: null, days: [], week });
    }
  });
  it("has no page for a day without an edition", async () => {
    expect(await getBriefPage(fakeDb(days, {}), "2020-01-01", NOW)).toBeNull();
  });
  it("explains a missing table on the tab and leaves the home page working", async () => {
    const missing = { error: { code: "PGRST205" } };
    expect((await getBriefPage(fakeDb(missing, missing), null, NOW))?.week).toBe("not-set-up");
    expect(await getHomeBrief(fakeDb(missing), NOW)).toBeNull();
  });
  it("leaves the home page alone from Monday and for an empty edition", async () => {
    const one = { data: { edition: { findings: [raw("One")] } } };
    expect(await getHomeBrief(fakeDb(one), NOW)).toMatchObject({ day: "2027-01-01" });
    expect(await getHomeBrief(fakeDb(one), new Date("2027-01-04T06:00:00Z"))).toBeNull();
    expect(await getHomeBrief(fakeDb({ data: { edition: { findings: [] } } }), NOW)).toBeNull();
  });
});

describe("focus box", () => {
  beforeEach(() => upsert.mockReset());
  it("shows the default until something is saved", () => {
    expect(html(<FocusBox focus="" action={async (s) => s} />)).toContain(DEFAULT_FOCUS);
    expect(html(<FocusBox focus="Only DAX" action={async (s) => s} />)).toContain("Only DAX");
  });
  it("trims, limits, and stores nothing for the default", () => {
    expect(cleanFocus("  DAX\r\nagents ")).toBe("DAX\nagents");
    expect(cleanFocus("x".repeat(5000))).toHaveLength(FOCUS_MAX);
    expect(cleanFocus(DEFAULT_FOCUS)).toBe("");
    expect(cleanFocus(null)).toBe("");
  });
  it("saves to the signed-in user's own row", async () => {
    upsert.mockResolvedValue({ error: null });
    const { updateFocus } = await import("@/app/(site)/brief/actions");
    const f = new FormData();
    f.set("focus", " Only DAX ");
    expect(await updateFocus({ focus: "", status: "idle" }, f)).toEqual({ focus: "Only DAX", status: "saved" });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: "user-1", interest_profile: "Only DAX" }), { onConflict: "user_id" });
  });
  it("keeps the typed text when saving fails", async () => {
    upsert.mockResolvedValue({ error: { message: "down" } });
    const { updateFocus } = await import("@/app/(site)/brief/actions");
    const f = new FormData();
    f.set("focus", "Only DAX");
    expect(await updateFocus({ focus: "", status: "idle" }, f)).toEqual({ focus: "Only DAX", status: "failed" });
  });
});
