import { describe, expect, it } from "vitest";
import { collectSources } from "@/lib/check/sources";

const text = (citations: unknown[]) => ({ type: "text", text: "x", citations });

describe("collectSources", () => {
  it("collects search and fetch citations with titles and quotes", () => {
    const s = collectSources([
      text([{ type: "web_search_result_location", url: "https://rbi.org.in/a", title: "State Finances 2025-26", cited_text: "Outstanding liabilities..." }]),
      text([{ type: "char_location", url: "https://www.indiabudget.gov.in/b.pdf", title: null, cited_text: "x".repeat(300) }]),
    ]);
    expect(s).toEqual([
      { url: "https://rbi.org.in/a", title: "State Finances 2025-26", quote: "Outstanding liabilities..." },
      { url: "https://www.indiabudget.gov.in/b.pdf", title: "www.indiabudget.gov.in", quote: "x".repeat(150) },
    ]);
  });
  it("lists each URL once and drops non-https links", () => {
    const s = collectSources([
      text([{ url: "https://pib.gov.in/1", title: "PIB" }, { url: "https://pib.gov.in/1", title: "PIB again" }]),
      text([{ url: "http://insecure.gov.in/2", title: "old" }, { url: "javascript:alert(1)", title: "bad" }]),
    ]);
    expect(s.map((x) => x.url)).toEqual(["https://pib.gov.in/1"]);
  });
  it("adds MoSPI when its official server was used", () => {
    const s = collectSources([{ type: "mcp_tool_use", name: "get_gdp", server_name: "mospi", input: {} }]);
    expect(s).toEqual([{ url: "https://esankhyiki.mospi.gov.in/", title: "MoSPI eSankhyiki (official statistics API)" }]);
  });
  it("returns nothing when nothing was cited", () => {
    expect(collectSources([{ type: "text", text: "x" }, null, "junk"])).toEqual([]);
  });
});
