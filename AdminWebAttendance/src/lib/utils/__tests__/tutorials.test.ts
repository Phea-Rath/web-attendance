import { describe, expect, it } from "vitest";
import {
  formatTutorialTitle,
  parseTutorialEntries,
  parseTutorialKey,
} from "../tutorials";

describe("formatTutorialTitle", () => {
  it("converts camelCase to Title Case with spaces", () => {
    expect(formatTutorialTitle("newFeature")).toBe("New Feature");
    expect(formatTutorialTitle("howToCheckIn")).toBe("How To Check In");
  });

  it("handles snake_case, kebab-case, and acronyms", () => {
    expect(formatTutorialTitle("new_feature")).toBe("New Feature");
    expect(formatTutorialTitle("new-feature")).toBe("New Feature");
    expect(formatTutorialTitle("QRCodeSetup")).toBe("QR Code Setup");
  });

  it("preserves already formatted titles", () => {
    expect(formatTutorialTitle("Tutorial")).toBe("Tutorial");
    expect(formatTutorialTitle("New Feature")).toBe("New Feature");
  });
});

describe("parseTutorialKey", () => {
  it("extracts numeric order prefix and formats display title", () => {
    expect(parseTutorialKey("1_newFeature")).toEqual({
      order: 1,
      title: "New Feature",
    });
    expect(parseTutorialKey("12_attendanceReport")).toEqual({
      order: 12,
      title: "Attendance Report",
    });
  });

  it("assigns Infinity order when no numeric prefix exists", () => {
    expect(parseTutorialKey("Tutorial")).toEqual({
      order: Number.POSITIVE_INFINITY,
      title: "Tutorial",
    });
  });
});

describe("parseTutorialEntries", () => {
  it("sorts numerically by order prefix and places unnumbered entries last", () => {
    const entries = parseTutorialEntries({
      "10_advancedSetup": "https://youtu.be/10",
      "2_quickStart": "https://youtu.be/2",
      "1_newFeature": "https://youtu.be/1",
      Tutorial: "https://youtu.be/t",
    });

    expect(entries.map((e) => ({ order: e.order, title: e.title, url: e.url }))).toEqual([
      { order: 1, title: "New Feature", url: "https://youtu.be/1" },
      { order: 2, title: "Quick Start", url: "https://youtu.be/2" },
      { order: 10, title: "Advanced Setup", url: "https://youtu.be/10" },
      { order: Number.POSITIVE_INFINITY, title: "Tutorial", url: "https://youtu.be/t" },
    ]);
  });

  it("handles null or undefined input", () => {
    expect(parseTutorialEntries(null)).toEqual([]);
    expect(parseTutorialEntries(undefined)).toEqual([]);
  });
});
