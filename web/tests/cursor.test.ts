import { describe, expect, it } from "vitest";
import { cursorFilter, decodeCursor, encodeCursor } from "@/lib/cursor";

const ID = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";
const T = "2026-12-13T06:00:00+00:00";

describe("paging cursor", () => {
  it("round-trips time and id", () => {
    expect(decodeCursor(encodeCursor(T, ID))).toEqual({ lastUpdated: new Date(T).toISOString(), id: ID });
  });
  it("rejects junk", () => {
    expect(decodeCursor("not-a-cursor")).toBeNull();
    expect(decodeCursor(`${T}|not-a-uuid`)).toBeNull();
    expect(decodeCursor(`yesterday|${ID}`)).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
  it("pages past stories that share a timestamp", () => {
    const iso = new Date(T).toISOString();
    expect(cursorFilter({ lastUpdated: iso, id: ID })).toBe(
      `last_updated.lt.${iso},and(last_updated.eq.${iso},id.lt.${ID})`,
    );
  });
});
