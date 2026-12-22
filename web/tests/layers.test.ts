import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : n.endsWith(".tsx") ? [join(dir, n)] : []));
const z = (text: string) => [...text.matchAll(/\bz-(\d+)\b/g)].map((m) => Number(m[1]));

describe("the pinned header stays on top while scrolling", () => {
  it("sits above every layer used inside the page", () => {
    const header = readFileSync(join(ROOT, "components/SiteHeader.tsx"), "utf8");
    const headerZ = Math.max(...z(header.match(/<header[^>]*>/)![0]));
    const others = files(join(ROOT, "components"))
      .concat(files(join(ROOT, "app")))
      .filter((f) => !f.endsWith("SiteHeader.tsx"))
      .flatMap((f) => z(readFileSync(f, "utf8")));
    expect(headerZ).toBeGreaterThan(Math.max(0, ...others));
  });
});
