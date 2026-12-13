import { describe, expect, it } from "vitest";
import { timeAgoIST } from "@/lib/time";

const now = new Date("2026-12-13T12:00:00Z");

describe("timeAgoIST", () => {
  it("says just now under a minute", () => {
    expect(timeAgoIST(new Date("2026-12-13T11:59:30Z"), now)).toBe("just now");
  });
  it("uses minutes under an hour", () => {
    expect(timeAgoIST(new Date("2026-12-13T11:20:00Z"), now)).toBe("40 min ago");
  });
  it("uses hours under a day", () => {
    expect(timeAgoIST(new Date("2026-12-13T09:00:00Z"), now)).toBe("3h ago");
  });
  it("shows the IST date and time after a day", () => {
    expect(timeAgoIST(new Date("2026-12-11T13:00:00Z"), now)).toBe("11 Dec, 18:30");
  });
});
