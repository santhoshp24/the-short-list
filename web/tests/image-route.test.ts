import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const maybeSingle = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
  })),
}));
const fetchImage = vi.fn();
vi.mock("@/lib/image-proxy", () => ({ fetchImage: (...a: unknown[]) => fetchImage(...a) }));

const ID = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";
const call = async (id: string) => {
  const { GET } = await import("@/app/img/[id]/route");
  return GET(new NextRequest(`https://site.com/img/${id}`), { params: Promise.resolve({ id }) });
};

beforeEach(() => {
  process.env.ALLOWED_EMAIL = "santosh@example.com";
  getUser.mockReset();
  maybeSingle.mockReset();
  fetchImage.mockReset();
});

describe("GET /img/[id]", () => {
  it("refuses anyone not signed in as the owner", async () => {
    getUser.mockResolvedValue({ data: { user: { email: "stranger@example.com" } } });
    expect((await call(ID)).status).toBe(401);
    expect(fetchImage).not.toHaveBeenCalled();
  });

  it("returns 404 for a bad id or an article without an image", async () => {
    getUser.mockResolvedValue({ data: { user: { email: "santosh@example.com" } } });
    expect((await call("../etc")).status).toBe(404);
    maybeSingle.mockResolvedValue({ data: { image_url: null } });
    expect((await call(ID)).status).toBe(404);
  });

  it("serves the stored image privately with safe headers", async () => {
    getUser.mockResolvedValue({ data: { user: { email: "santosh@example.com" } } });
    maybeSingle.mockResolvedValue({ data: { image_url: "https://cdn.com/a.jpg" } });
    fetchImage.mockResolvedValue({ body: new Uint8Array([1, 2, 3]).buffer, type: "image/jpeg" });
    const res = await call(ID);
    expect(res.status).toBe(200);
    expect(fetchImage.mock.calls[0][0]).toBe("https://cdn.com/a.jpg");
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("private");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("returns 502 when the publisher's image can't be fetched", async () => {
    getUser.mockResolvedValue({ data: { user: { email: "santosh@example.com" } } });
    maybeSingle.mockResolvedValue({ data: { image_url: "https://cdn.com/a.jpg" } });
    fetchImage.mockResolvedValue(null);
    expect((await call(ID)).status).toBe(502);
  });

  it("logs which site refused, without the full link", async () => {
    getUser.mockResolvedValue({ data: { user: { email: "santosh@example.com" } } });
    maybeSingle.mockResolvedValue({ data: { image_url: "https://www.economist.com/img/secret-path.jpg?token=x" } });
    fetchImage.mockImplementation(async (_url: string, _f: unknown, onFail: (r: string) => void) => {
      onFail("status 403");
      return null;
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await call(ID)).status).toBe(502);
    expect(warn).toHaveBeenCalledWith("image fetch failed: www.economist.com status 403");
    warn.mockRestore();
  });
});
