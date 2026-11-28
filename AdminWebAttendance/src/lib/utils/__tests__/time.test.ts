import { describe, expect, it } from "vitest";
import {
  formatPhoneCambodia,
  formatTimeForStorage,
  from24HourInput,
  htmlToQuillDeltaJson,
  normalizeStoredTime,
  parseStoredTime,
  quillOrTextToHtml,
  stripRichText,
  to24HourInput,
} from "@/lib/utils/time";

describe("time, phone, and rich-text utilities", () => {
  it("parses English and Khmer stored times into canonical hh:mm AM/PM", () => {
    expect(parseStoredTime("08:30 AM")).toEqual({ hour: 8, minute: 30 });
    expect(parseStoredTime("05:45 ល្ងាច")).toEqual({ hour: 17, minute: 45 });
    expect(parseStoredTime("07:05 ព្រឹក")).toEqual({ hour: 7, minute: 5 });
    expect(formatTimeForStorage({ hour: 17, minute: 5 })).toBe("05:05 PM");
    expect(normalizeStoredTime("14:20")).toBe("02:20 PM");
    expect(to24HourInput("05:30 PM")).toBe("17:30");
    expect(from24HourInput("08:00")).toBe("08:00 AM");
  });

  it("formats Cambodia phone numbers consistently", () => {
    expect(formatPhoneCambodia("012 345 678")).toBe("+85512345678");
    expect(formatPhoneCambodia("85512345678")).toBe("+85512345678");
    expect(formatPhoneCambodia("+855 99 888 777")).toBe("+85599888777");
  });

  it("converts Quill Delta JSON <-> HTML cleanly", () => {
    const delta = JSON.stringify([
      { insert: "Hello ", attributes: { bold: true } },
      { insert: "Team\n" },
    ]);
    const html = quillOrTextToHtml(delta);
    expect(html).toContain("<strong>Hello </strong>");
    expect(stripRichText(delta)).toBe("Hello Team");

    const backToDelta = htmlToQuillDeltaJson("<p><strong>Hi</strong> all</p>");
    const ops = JSON.parse(backToDelta) as Array<{ insert: string }>;
    expect(ops.some((op) => op.insert === "Hi")).toBe(true);
  });
});
