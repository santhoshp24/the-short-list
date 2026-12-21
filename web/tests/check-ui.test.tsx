import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Answer } from "@/components/check/Answer";
import { VerdictBadge } from "@/components/check/VerdictBadge";
import { VERDICTS } from "@/lib/check/verdict";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("VerdictBadge", () => {
  it("shows each label", () => {
    for (const v of VERDICTS) expect(html(<VerdictBadge verdict={v} />)).toContain(v.replace("'", "&#x27;"));
  });
  it("colours False and Accurate differently", () => {
    expect(html(<VerdictBadge verdict="False" />)).toContain("#D9959B");
    expect(html(<VerdictBadge verdict="Accurate" />)).toContain("#A3BE8C");
  });
});

describe("Answer", () => {
  it("turns VERDICT lines into badges and hides the raw line", () => {
    const out = html(<Answer content={"VERDICT: False\n\n**The claim** GDP grew 9% [1]."} sources={[]} />);
    expect(out).toContain("False");
    expect(out).not.toContain("VERDICT:");
    expect(out).toContain("<strong>The claim</strong>");
  });
  it("drops javascript and http links to plain text", () => {
    const out = html(<Answer content={"[bad](javascript:alert(1)) and [old](http://x.gov.in)"} sources={[]} />);
    expect(out).not.toContain("<a");
    expect(out).toContain("bad");
    expect(out).toContain("old");
  });
  it("does not render raw HTML from the model", () => {
    const out = html(<Answer content={'Hi <script>alert(1)</script><img src=x onerror="x()">'} sources={[]} />);
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
  });
  it("opens https links safely in a new tab", () => {
    const out = html(<Answer content={"[RBI](https://rbi.org.in/x)"} sources={[]} />);
    expect(out).toContain('href="https://rbi.org.in/x"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });
  it("lists the sources it was given as numbered links", () => {
    const out = html(
      <Answer content="Text" sources={[{ url: "https://rbi.org.in/a", title: "RBI State Finances" }, { url: "https://pib.gov.in/b", title: "PIB release" }]} />,
    );
    expect(out).toMatch(/<ol[^>]*>[\s\S]*RBI State Finances[\s\S]*PIB release[\s\S]*<\/ol>/);
    expect(out).toContain('href="https://pib.gov.in/b"');
  });
});

describe("Answer — several claims", () => {
  it("puts each badge above its own claim", () => {
    const out = html(<Answer content={"VERDICT: False\nClaim about debt\n\nVERDICT: Accurate\nClaim about GDP"} sources={[]} />);
    const order = ["False", "Claim about debt", "Accurate", "Claim about GDP"].map((s) => out.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
