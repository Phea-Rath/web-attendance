import { describe, expect, it } from "vitest";
import {
  buildSafeReportFilename,
  formatShiftCellForPdf,
  needsComplexTextShaping,
  wrapTextByWidth,
} from "../pdfExport";

describe("pdfExport Khmer & complex Unicode helpers", () => {
  it("detects Khmer script while leaving ASCII/Latin vector text untouched", () => {
    expect(needsComplexTextShaping("សុខ ដារ៉ា")).toBe(true);
    expect(needsComplexTextShaping("ក្រុមហ៊ុន KV9")).toBe(true);
    expect(needsComplexTextShaping("១២៣")).toBe(true);

    expect(needsComplexTextShaping("Chan Ratanak")).toBe(false);
    expect(needsComplexTextShaping("KV9 Cambodia Co.,Ltd — Attendance Report")).toBe(false);
    expect(needsComplexTextShaping("13 (426m)")).toBe(false);
  });

  it("wraps long Khmer/mixed strings within max width without losing characters", () => {
    const wrapped = wrapTextByWidth(
      "សុខ ដារ៉ា វិចិត្រ សំណាង",
      70,
      (candidate) => candidate.length * 6,
    );
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped.join(" ").replace(/\s+/g, "")).toBe("សុខដារ៉ាវិចិត្រសំណាង");
  });

  it("preserves Khmer names and strips unsafe path characters in export filenames", () => {
    expect(buildSafeReportFilename("KV9 Cambodia Co.,Ltd", "Attendance_Report.pdf")).toBe(
      "KV9_Cambodia_Co.,Ltd_Attendance_Report.pdf",
    );
    expect(buildSafeReportFilename("ក្រុមហ៊ុន ខេវី៩ / Phnom Penh", "Attendance_Report.pdf")).toBe(
      "ក្រុមហ៊ុន_ខេវី៩_Phnom_Penh_Attendance_Report.pdf",
    );
  });

  it("formats shift check-in/out timings into two-line sheet notation", () => {
    expect(formatShiftCellForPdf("08:18 AM (Late 18m)")).toBe("8:18 AM\nLate: (18min)");
    expect(formatShiftCellForPdf("07:50 AM (Early 9m)")).toBe("7:50 AM\nEarly: (9min)");
    expect(formatShiftCellForPdf("04:29 PM (D/E 30m)")).toBe("4:29 PM\nD/E: (30min)");
    expect(formatShiftCellForPdf("Leave")).toBe("Leave (Leave)");
    expect(formatShiftCellForPdf(null)).toBe("--");
  });
});
