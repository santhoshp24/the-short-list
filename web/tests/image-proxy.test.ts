import { describe, expect, it, vi } from "vitest";
import { fetchImage, isFetchableImageUrl } from "@/lib/image-proxy";

const jpeg = (bytes = 10, extra: Record<string, string> = {}) =>
  new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": "image/jpeg", ...extra } });

describe("isFetchableImageUrl", () => {
  it("accepts ordinary https image links", () => {
    expect(isFetchableImageUrl("https://ichef.bbci.co.uk/news/1024/a.jpg")).toBe(true);
  });
  it("refuses http, credentials, odd ports and internal hosts", () => {
    for (const url of [
      "http://cdn.com/a.jpg",
      "https://user:pw@cdn.com/a.jpg",
      "https://cdn.com:8443/a.jpg",
      "https://localhost/a.jpg",
      "https://127.0.0.1/a.jpg",
      "https://10.0.0.5/a.jpg",
      "https://[::1]/a.jpg",
      "https://metadata.google.internal/a.jpg",
      "https://printer.local/a.jpg",
      "not a url",
    ]) {
      expect(isFetchableImageUrl(url), url).toBe(false);
    }
  });
});

describe("fetchImage", () => {
  it("returns a normal photo", async () => {
    const f = vi.fn().mockResolvedValue(jpeg(10));
    const img = await fetchImage("https://cdn.com/a.jpg", f);
    expect(img?.type).toBe("image/jpeg");
    expect(img?.body.byteLength).toBe(10);
  });

  it("refuses SVG and non-images", async () => {
    const svg = new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } });
    expect(await fetchImage("https://cdn.com/a.svg", vi.fn().mockResolvedValue(svg))).toBeNull();
    const html = new Response("<html>", { headers: { "content-type": "text/html" } });
    expect(await fetchImage("https://cdn.com/a", vi.fn().mockResolvedValue(html))).toBeNull();
  });

  it("refuses files over 5 MB", async () => {
    const big = jpeg(5 * 1024 * 1024 + 1);
    expect(await fetchImage("https://cdn.com/a.jpg", vi.fn().mockResolvedValue(big))).toBeNull();
  });

  it("follows a safe redirect but not one to an unsafe address", async () => {
    const hop = (to: string) => new Response(null, { status: 302, headers: { location: to } });
    const ok = vi.fn().mockResolvedValueOnce(hop("https://cdn2.com/b.jpg")).mockResolvedValueOnce(jpeg(5));
    expect((await fetchImage("https://cdn.com/a.jpg", ok))?.body.byteLength).toBe(5);
    const bad = vi.fn().mockResolvedValueOnce(hop("https://169.254.169.254/latest"));
    expect(await fetchImage("https://cdn.com/a.jpg", bad)).toBeNull();
    expect(bad).toHaveBeenCalledTimes(1);
  });

  it("gives up on errors and failed responses", async () => {
    expect(await fetchImage("https://cdn.com/a.jpg", vi.fn().mockRejectedValue(new Error("down")))).toBeNull();
    expect(await fetchImage("https://cdn.com/a.jpg", vi.fn().mockResolvedValue(new Response("", { status: 404 })))).toBeNull();
  });
});

describe("fetchImage — failure reasons for the logs", () => {
  const reasons = async (f: ReturnType<typeof vi.fn>, url = "https://cdn.com/a.jpg") => {
    const seen: string[] = [];
    await fetchImage(url, f as unknown as typeof fetch, (r) => seen.push(r));
    return seen;
  };
  it("names the status when the publisher refuses", async () => {
    expect(await reasons(vi.fn().mockResolvedValue(new Response("", { status: 403 })))).toEqual(["status 403"]);
  });
  it("names the type when it isn't a photo", async () => {
    const html = new Response("<html>", { headers: { "content-type": "text/html" } });
    expect(await reasons(vi.fn().mockResolvedValue(html))).toEqual(["type text/html"]);
  });
  it("names unsafe addresses, oversize files and network errors", async () => {
    expect(await reasons(vi.fn(), "http://cdn.com/a.jpg")).toEqual(["unsafe url"]);
    expect(await reasons(vi.fn().mockResolvedValue(jpeg(5 * 1024 * 1024 + 1)))).toEqual(["too large"]);
    expect(await reasons(vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "TimeoutError" })))).toEqual(["error TimeoutError"]);
  });
  it("says nothing when the photo loads", async () => {
    expect(await reasons(vi.fn().mockResolvedValue(jpeg(10)))).toEqual([]);
  });
});
