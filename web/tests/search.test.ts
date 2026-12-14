import { describe, expect, it } from "vitest";
import { ilikePattern, normalizeQuery } from "@/lib/search";

describe("normalizeQuery", () => {
  it("trims and collapses spaces", () => {
    expect(normalizeQuery("  red   sea  ")).toBe("red sea");
  });
  it("ignores empty or one-letter searches", () => {
    expect(normalizeQuery("")).toBeNull();
    expect(normalizeQuery(" a ")).toBeNull();
    expect(normalizeQuery(undefined)).toBeNull();
  });
  it("caps very long input", () => {
    expect(normalizeQuery("x".repeat(500))?.length).toBe(100);
  });
});

describe("ilikePattern", () => {
  it("matches anywhere in the headline", () => {
    expect(ilikePattern("red sea")).toBe("%red sea%");
  });
  it("treats wildcard characters as plain text", () => {
    expect(ilikePattern("100%_off\\")).toBe("%100\\%\\_off\\\\%");
  });
});
