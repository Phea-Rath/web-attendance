import { describe, expect, it } from "vitest";
import { getSeason, isChristmasSeason } from "@/lib/utils/season";

describe("season detection", () => {
  it("is Christmas season from 1 December through 6 January", () => {
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 25))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 31, 23, 59))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 6, 23, 59))).toBe(true);
  });

  it("is not Christmas season outside that window", () => {
    expect(isChristmasSeason(new Date(2026, 10, 30, 23, 59))).toBe(false);
    expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 6, 15))).toBe(false);
  });

  it("maps the date to a season name", () => {
    expect(getSeason(new Date(2026, 11, 19))).toBe("christmas");
    expect(getSeason(new Date(2026, 4, 1))).toBe("none");
  });
});
