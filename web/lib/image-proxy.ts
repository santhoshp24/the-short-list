import "server-only";

/** Fetch a publisher's image for an article, safely: https only, public hosts only, photo formats only, size-capped. */
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

const PRIVATE_V4 = [/^10\./, /^127\./, /^0\./, /^169\.254\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];

export function isFetchableImageUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.startsWith("[")) return false; // no bare names, no IPv6 literals
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) && PRIVATE_V4.some((r) => r.test(host))) return false;
  return true;
}

export type FetchedImage = { body: ArrayBuffer; type: string };

export async function fetchImage(
  url: string,
  fetchImpl: typeof fetch = fetch,
  onFail: (reason: string) => void = () => {},
): Promise<FetchedImage | null> {
  let current = url;
  const fail = (reason: string) => {
    onFail(reason);
    return null;
  };
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isFetchableImageUrl(current)) return fail("unsafe url");
      const res = await fetchImpl(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: ALLOWED_IMAGE_TYPES.join(","), "User-Agent": "TheShortList/1.0 (+personal reader)" },
      });
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get("location");
        if (!next) return fail("redirect without location");
        current = new URL(next, current).toString();
        continue;
      }
      if (res.status !== 200) return fail(`status ${res.status}`);
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.includes(type)) return fail(`type ${type || "missing"}`);
      if (Number(res.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) return fail("too large");
      const body = await res.arrayBuffer();
      if (body.byteLength > MAX_IMAGE_BYTES) return fail("too large");
      return { body, type };
    }
    return fail("too many redirects");
  } catch (err) {
    return fail(`error ${err instanceof Error ? err.name : "unknown"}`);
  }
}
