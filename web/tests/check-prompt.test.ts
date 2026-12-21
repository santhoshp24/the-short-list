import { describe, expect, it } from "vitest";
import { buildCheckRequest, OFFICIAL_DOMAINS, systemPrompt } from "@/lib/check/prompt";
import { VERDICTS } from "@/lib/check/verdict";

type Tool = { type: string; name?: string; max_uses?: number; allowed_domains?: string[]; mcp_server_name?: string };

describe("buildCheckRequest", () => {
  const history = [
    { role: "user" as const, content: "Telangana debt is 4 lakh crore" },
    { role: "assistant" as const, content: "VERDICT: Misleading\n..." },
  ];
  const req = buildCheckRequest(history, "what about per capita?", "claude-test");
  const tools = req.tools as Tool[];
  const byType = (prefix: string) => tools.find((t) => t.type.startsWith(prefix));

  it("limits search and fetch to official domains", () => {
    expect(OFFICIAL_DOMAINS).toEqual(["gov.in", "nic.in", "rbi.org.in"]);
    expect(byType("web_search")).toMatchObject({ type: "web_search_20250305", name: "web_search", max_uses: 8, allowed_domains: OFFICIAL_DOMAINS });
    expect(byType("web_fetch")).toMatchObject({ type: "web_fetch_20250910", name: "web_fetch", max_uses: 6, allowed_domains: OFFICIAL_DOMAINS, citations: { enabled: true } });
  });
  it("connects MoSPI's official server", () => {
    expect(req.mcp_servers).toEqual([{ type: "url", url: "https://mcp.mospi.gov.in/", name: "mospi" }]);
    expect(byType("mcp_toolset")).toMatchObject({ mcp_server_name: "mospi" });
    expect(req.betas).toContain("mcp-client-2025-11-20");
  });
  it("sends the history then the new question", () => {
    expect(req.model).toBe("claude-test");
    expect(req.max_tokens).toBe(8000);
    expect(req.messages).toEqual([...history, { role: "user", content: "what about per capita?" }]);
  });
});

describe("systemPrompt", () => {
  const p = systemPrompt(new Date("2026-12-22T00:00:00Z"));
  it("names every verdict and the machine-readable line", () => {
    for (const v of VERDICTS) expect(p).toContain(v);
    expect(p).toContain("VERDICT:");
  });
  it("forbids figures from memory and requires neutrality", () => {
    expect(p).toMatch(/never from memory/i);
    expect(p).toMatch(/neutral/i);
  });
  it("tells the agent today's date", () => {
    expect(p).toContain("22 December 2026");
  });
});

describe("systemPrompt — grounding rules", () => {
  const p = systemPrompt();
  it("treats press releases as claims, not evidence", () => {
    expect(p).toMatch(/press releases?[^.]*are statements, not evidence/i);
  });
  it("lets follow-ups reuse figures already cited in the chat", () => {
    expect(p).toMatch(/already cited earlier in this chat/i);
  });
  it("defines Partly accurate as a small error", () => {
    expect(p).toMatch(/Partly accurate: [^\n]*small error/);
  });
  it("keeps fetched documents to a size that fits", () => {
    const fetch = (buildCheckRequest([], "x", "m").tools as { type: string; max_content_tokens?: number }[]).find((t) => t.type.startsWith("web_fetch"));
    expect(fetch?.max_content_tokens).toBe(25000);
  });
});
