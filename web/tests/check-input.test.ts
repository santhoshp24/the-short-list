import { describe, expect, it } from "vitest";
import { parseCheckBody, titleFrom } from "@/lib/check/input";

const ID = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";

describe("titleFrom", () => {
  it("uses the first line, with spaces tidied", () => {
    expect(titleFrom("  Telangana   debt is ₹4 lakh crore \nsecond line")).toBe("Telangana debt is ₹4 lakh crore");
  });
  it("cuts long titles at 80 characters with an ellipsis", () => {
    const t = titleFrom("a".repeat(200));
    expect(t).toHaveLength(80);
    expect(t.endsWith("…")).toBe(true);
  });
  it("skips blank leading lines", () => {
    expect(titleFrom("\n\n  GDP grew 8%")).toBe("GDP grew 8%");
  });
});

describe("parseCheckBody", () => {
  it("accepts a new check", () => {
    expect(parseCheckBody({ message: "  GDP grew 8% " })).toEqual({ conversationId: null, message: "GDP grew 8%" });
  });
  it("accepts a follow-up", () => {
    expect(parseCheckBody({ conversationId: ID, message: "per capita?" })).toEqual({ conversationId: ID, message: "per capita?" });
  });
  it("rejects empty, too long and wrong-type messages", () => {
    for (const body of [{ message: "   " }, { message: "x".repeat(4001) }, { message: 42 }, {}, null, "text", []]) {
      expect(parseCheckBody(body), JSON.stringify(body)).toHaveProperty("error");
    }
  });
  it("allows exactly 4000 characters", () => {
    expect(parseCheckBody({ message: "x".repeat(4000) })).not.toHaveProperty("error");
  });
  it("rejects a malformed conversation id", () => {
    expect(parseCheckBody({ conversationId: "../x", message: "hi" })).toHaveProperty("error");
  });
});
