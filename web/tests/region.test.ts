import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("deployment region", () => {
  it("runs server code in Mumbai, next to the database", () => {
    const config = JSON.parse(readFileSync(join(__dirname, "..", "vercel.json"), "utf8"));
    expect(config.regions).toEqual(["bom1"]);
  });
});
