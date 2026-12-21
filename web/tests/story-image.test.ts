import { describe, expect, it } from "vitest";
import { pickImageId } from "@/lib/story-image";

const a = (id: string, at: string, image_url: string | null) => ({ id, published_at: at, image_url });

describe("pickImageId", () => {
  it("uses the first-published article's photo when it has one", () => {
    expect(pickImageId([a("2", "2026-12-15T09:00Z", "https://x/2.jpg"), a("1", "2026-12-15T08:00Z", "https://x/1.jpg")])).toBe("1");
  });
  it("otherwise uses the newest article that has a photo", () => {
    expect(
      pickImageId([a("1", "2026-12-15T08:00Z", null), a("2", "2026-12-15T09:00Z", "https://x/2.jpg"), a("3", "2026-12-15T10:00Z", "https://x/3.jpg")]),
    ).toBe("3");
  });
  it("returns null when no article has a photo", () => {
    expect(pickImageId([a("1", "2026-12-15T08:00Z", null)])).toBeNull();
    expect(pickImageId([])).toBeNull();
  });
});
