import { describe, expect, it } from "vitest";
import { parseVerdicts, splitByVerdicts, VERDICTS } from "@/lib/check/verdict";

describe("parseVerdicts", () => {
  it("lists the five labels in order", () => {
    expect(VERDICTS).toEqual(["Accurate", "Partly accurate", "Misleading", "False", "Can't verify"]);
  });
  it("pulls out one verdict and removes its line", () => {
    const r = parseVerdicts("VERDICT: False\n\n**The claim** GDP grew 9%.");
    expect(r.verdicts).toEqual(["False"]);
    expect(r.body).toBe("**The claim** GDP grew 9%.");
  });
  it("keeps several verdicts in order", () => {
    const r = parseVerdicts("VERDICT: Accurate\nfirst\n\nVERDICT: Misleading\nsecond");
    expect(r.verdicts).toEqual(["Accurate", "Misleading"]);
    expect(r.body).not.toContain("VERDICT");
  });
  it("accepts any case and a curly apostrophe", () => {
    expect(parseVerdicts("verdict: misleading").verdicts).toEqual(["Misleading"]);
    expect(parseVerdicts("VERDICT: Can’t verify").verdicts).toEqual(["Can't verify"]);
    expect(parseVerdicts("  VERDICT:   partly accurate  ").verdicts).toEqual(["Partly accurate"]);
  });
  it("drops unknown labels without inventing one", () => {
    const r = parseVerdicts("VERDICT: Pants on fire\nText");
    expect(r.verdicts).toEqual([]);
    expect(r.body).toBe("Text");
  });
  it("leaves text without verdict lines alone", () => {
    expect(parseVerdicts("Just text\nmore")).toEqual({ verdicts: [], body: "Just text\nmore" });
  });
  it("ignores VERDICT mentioned mid-sentence", () => {
    expect(parseVerdicts("The VERDICT: False label means...").verdicts).toEqual([]);
  });
});

describe("parseVerdicts — emphasis", () => {
  it("reads bolded or punctuated labels", () => {
    expect(parseVerdicts("VERDICT: **False**").verdicts).toEqual(["False"]);
    expect(parseVerdicts("**VERDICT: Misleading**").verdicts).toEqual(["Misleading"]);
    expect(parseVerdicts("**VERDICT:** _Accurate_.").verdicts).toEqual(["Accurate"]);
    expect(parseVerdicts("**VERDICT: Misleading**\nText").body).toBe("Text");
  });
});

describe("splitByVerdicts", () => {
  it("pairs each verdict with the text that follows it", () => {
    expect(splitByVerdicts("Intro\n\nVERDICT: False\nClaim A\n\nVERDICT: Accurate\nClaim B")).toEqual([
      { verdict: null, body: "Intro" },
      { verdict: "False", body: "Claim A" },
      { verdict: "Accurate", body: "Claim B" },
    ]);
  });
  it("returns the whole text when there are no verdicts", () => {
    expect(splitByVerdicts("Just text")).toEqual([{ verdict: null, body: "Just text" }]);
  });
});
