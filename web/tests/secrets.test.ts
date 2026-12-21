import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}
const source = ["app", "components", "lib"].flatMap((d) => files(join(ROOT, d)));

describe("the Anthropic key stays on the server", () => {
  it("is read in exactly one server-only file", () => {
    const readers = source.filter((f) => readFileSync(f, "utf8").includes("ANTHROPIC_API_KEY")).map((f) => relative(ROOT, f));
    expect(readers).toEqual(["lib/check/client.ts"]);
    expect(readFileSync(join(ROOT, "lib/check/client.ts"), "utf8")).toContain('import "server-only"');
  });
  it("is never in a browser file or a public variable", () => {
    for (const f of source) {
      const text = readFileSync(f, "utf8");
      if (text.includes('"use client"')) expect(text, f).not.toMatch(/ANTHROPIC|check\/client/);
      expect(text, f).not.toContain("NEXT_PUBLIC_ANTHROPIC");
    }
  });
});
