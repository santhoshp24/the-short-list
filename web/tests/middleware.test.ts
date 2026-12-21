import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser, signOut: vi.fn() } }),
}));

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  process.env.ALLOWED_EMAIL = "santosh@example.com";
  getUser.mockReset();
});

async function run(path: string) {
  const { middleware } = await import("@/middleware");
  return middleware(new NextRequest(new URL(path, "https://shortlist.example.com")));
}

describe("middleware", () => {
  it("redirects a signed-out visitor from / to /login", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const res = await run("/");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://shortlist.example.com/login");
  });

  it("lets the login page through", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const res = await run("/login");
    expect(res.headers.get("location")).toBeNull();
  });

  it("redirects a stranger to /login?denied=1", async () => {
    getUser.mockResolvedValue({ data: { user: { email: "stranger@example.com" } } });
    const res = await run("/");
    expect(res.headers.get("location")).toBe("https://shortlist.example.com/login?denied=1");
  });

  it("sets a strict content security policy with a nonce", async () => {
    getUser.mockResolvedValue({ data: { user: { email: "santosh@example.com" } } });
    const res = await run("/");
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("answers API calls from signed-out visitors with 401, not a redirect", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const res = await run("/api/check");
    expect(res.status).toBe(401);
    expect(res.headers.get("location")).toBeNull();
    expect(await res.json()).toEqual({ error: "Sign in required" });
  });
});
