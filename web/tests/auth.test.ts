import { describe, expect, it } from "vitest";
import { decideAccess, isAllowedEmail } from "@/lib/auth";

describe("isAllowedEmail", () => {
  it("matches case-insensitively and ignores spaces", () => {
    expect(isAllowedEmail(" Santosh@Example.com ", "santosh@example.com")).toBe(true);
  });
  it("rejects missing and other emails", () => {
    expect(isAllowedEmail(undefined, "santosh@example.com")).toBe(false);
    expect(isAllowedEmail("other@example.com", "santosh@example.com")).toBe(false);
  });
  it("rejects everyone when no allowed email is configured", () => {
    expect(isAllowedEmail("santosh@example.com", "")).toBe(false);
  });
});

describe("decideAccess", () => {
  const allowed = "santosh@example.com";
  it("lets anyone reach the login and callback pages", () => {
    expect(decideAccess("/login", undefined, allowed)).toBe("allow");
    expect(decideAccess("/auth/callback", undefined, allowed)).toBe("allow");
  });
  it("sends signed-out visitors to login", () => {
    expect(decideAccess("/", undefined, allowed)).toBe("login");
    expect(decideAccess("/story/abc", undefined, allowed)).toBe("login");
  });
  it("denies signed-in users who are not on the list", () => {
    expect(decideAccess("/", "stranger@example.com", allowed)).toBe("deny");
  });
  it("allows the owner", () => {
    expect(decideAccess("/topic/india", "santosh@example.com", allowed)).toBe("allow");
  });
});
