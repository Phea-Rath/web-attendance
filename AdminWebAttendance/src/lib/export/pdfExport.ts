import jsPDF from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import {
  enumerateDates,
  type ReportDailyLog,
  type ReportEmployeeSummary,
} from "@/lib/domain/reports";
import { toYmd } from "@/lib/utils/time";
import { triggerBlobDownload } from "@/lib/utils/webShare";
import type { AppLanguage } from "@/providers/I18nProvider";

const COMPLEX_SCRIPT_REGEX =
  /[\u1780-\u17FF\u19E0-\u19FF]|[^\u0000-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D]/;
const KHMER_CHAR_REGEX = /[\u1780-\u17FF\u19E0-\u19FF]/;

const PDF_FONT_FAMILY =
  '"KhmerBattambang", "Kantumruy Pro", "Battambang", "Khmer OS System", "Noto Sans Khmer", sans-serif';

let fontsLoadedPromise: Promise<void> | null = null;

/**
 * Returns true if the text contains Khmer script or any character outside
 * jsPDF's built-in WinAnsi encoding that requires shaped rendering.
 */
export function needsComplexTextShaping(value: string): boolean {
  if (!value) return false;
  return COMPLEX_SCRIPT_REGEX.test(value);
}

/**
 * Produces a filesystem-safe export filename while preserving Latin and Khmer characters.
 */
export function buildSafeReportFilename(companyName: string, suffix: string): string {
  const cleaned = companyName
    .trim()
    .replace(/[/\\?%*:|"<>]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${cleaned || "Company"}_${suffix}`;
}

/**
 * Formats a report shift cell string into the compact two-line sheet notation
 * used in the PDF attendance grid (e.g. `8:18 AM\nLate: (18min)`).
 */
export function formatShiftCellForPdf(raw?: string | null): string {
  const val = (raw ?? "").trim();
  if (!val || val === "--") return "--";

  const lateMatch = val.match(/^(.+?)\s*\(Late\s+(\d+)m\)$/i);
  if (lateMatch) {
    return `${stripLeadingZeroTime(lateMatch[1])}\nLate: (${lateMatch[2]}min)`;
  }
  const earlyMatch = val.match(/^(.+?)\s*\(Early\s+(\d+)m\)$/i);
  if (earlyMatch) {
    return `${stripLeadingZeroTime(earlyMatch[1])}\nEarly: (${earlyMatch[2]}min)`;
  }
  const deMatch = val.match(/^(.+?)\s*\(D\/E\s+(\d+)m\)$/i);
  if (deMatch) {
    return `${stripLeadingZeroTime(deMatch[1])}\nD/E: (${deMatch[2]}min)`;
  }
  if (/^leave$/i.test(val)) {
    return "Leave (Leave)";
  }
  return stripLeadingZeroTime(val);
}

function stripLeadingZeroTime(timeStr: string): string {
  return timeStr.trim().replace(/^0(\d:\d{2}\s*(?:AM|PM))$/i, "$1");
}

function formatShortSheetDate(date: Date): string {
  const d = date.getDate();
  const m = date.getMonth() + 1;
  const yy = String(date.getFullYear()).slice(-2);
  return `${d}/${m}/${yy}`;
}

function formatShortSheetDay(date: Date, isKm: boolean): string {
  if (isKm) {
    return ["អា", "ច", "អ", "ព", "ព្រ", "សុ", "ស"][date.getDay()] ?? "";
  }
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getDay()] ?? "";
}

function formatHeaderPeriod(start?: Date, end?: Date, fallbackLabel?: string): string {
  if (start && end) {
    const fmt = (d: Date) =>
      new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      }).format(d);
    return `${fmt(start)} – ${fmt(end)}`;
  }
  return fallbackLabel ?? "";
}

function segmentWords(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const locale = KHMER_CHAR_REGEX.test(text) ? "km" : "en";
    const segmenter = new Intl.Segmenter(locale, { granularity: "word" });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return text.split(/(\s+)/).filter(Boolean);
}

/**
 * Wraps text into lines constrained to `maxWidth` using a supplied measurement callback.
 */
export function wrapTextByWidth(
  text: string,
  maxWidth: number,
  measureWidth: (candidate: string) => number,
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [""];
  if (measureWidth(trimmed) <= maxWidth) return [trimmed];

  const tokens = segmentWords(trimmed);
  const lines: string[] = [];
  let current = "";

  for (const token of tokens) {
    const candidate = `${current}${token}`;
    if (measureWidth(candidate) <= maxWidth || !current) {
      if (measureWidth(candidate) <= maxWidth) {
        current = candidate;
      } else {
        for (const ch of Array.from(token)) {
          const next = `${current}${ch}`;
          if (measureWidth(next) > maxWidth && current) {
            lines.push(current.trimEnd());
            current = ch;
          } else {
            current = next;
          }
        }
      }
    } else {
      lines.push(current.trimEnd());
      current = token.trimStart();
    }
  }

  if (current.trim()) {
    lines.push(current.trimEnd());
  }

  return lines.length > 0 ? lines : [trimmed];
}

export async function ensurePdfFontsLoaded(): Promise<void> {
  if (typeof window === "undefined" || typeof FontFace === "undefined") return;
  if (!fontsLoadedPromise) {
    fontsLoadedPromise = (async () => {
      try {
        const sources: Array<{ url: string; weight: string }> = [
          { url: "/fonts/Battambang-Regular.ttf", weight: "400" },
          { url: "/fonts/Battambang-Bold.ttf", weight: "700" },
        ];
        await Promise.all(
          sources.map(async ({ url, weight }) => {
            const res = await fetch(url);
            if (!res.ok) return;
            const buf = await res.arrayBuffer();
            const face = new FontFace("KhmerBattambang", buf, {
              weight,
              style: "normal",
            });
            const loaded = await face.load();
            document.fonts.add(loaded);
          }),
        );
        await document.fonts.ready;
      } catch {
        // Fall back cleanly if offline
      }
    })();
  }
  await fontsLoadedPromise;
}

async function loadLogoPng(
  url?: string | null,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!url || typeof document === "undefined") return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth || img.width || 120;
        c.height = img.naturalHeight || img.height || 40;
        const ctx = c.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: c.toDataURL("image/png"),
          width: c.width,
          height: c.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function getMeasureContext(fontSizePt: number, fontWeight: "400" | "700") {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.font = `${fontWeight} ${fontSizePt}px ${PDF_FONT_FAMILY}`;
  return ctx;
}

interface ShapedImageResult {
  dataUrl: string;
  widthPt: number;
  heightPt: number;
}

function renderLinesToPng(params: {
  lines: string[];
  fontSizePt: number;
  fontWeight: "400" | "700";
  color: string;
  align: "left" | "center" | "right";
  widthPt: number;
  lineHeightPt: number;
}): ShapedImageResult | null {
  if (typeof document === "undefined") return null;
  const { lines, fontSizePt, fontWeight, color, align, widthPt, lineHeightPt } = params;
  const scale = 4;
  const cssW = Math.max(2, Math.ceil(widthPt + 2));
  const cssH = Math.max(2, Math.ceil(lines.length * lineHeightPt));

  const canvas = document.createElement("canvas");
  canvas.width = cssW * scale;
  canvas.height = cssH * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.font = `${fontWeight} ${fontSizePt}px ${PDF_FONT_FAMILY}`;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = align;

  const x = align === "center" ? cssW / 2 : align === "right" ? cssW - 1 : 1;

  lines.forEach((line, idx) => {
    const y = (idx + 0.5) * lineHeightPt;
    ctx.fillText(line, x, y);
  });

  return {
    dataUrl: canvas.toDataURL("image/png"),
    widthPt: cssW,
    heightPt: cssH,
  };
}

function measureShapedText(params: {
  text: string;
  fontSizePt: number;
  fontWeight: "400" | "700";
  maxWidthPt: number;
}): { lines: string[]; widthPt: number; heightPt: number; lineHeightPt: number } {
  const { text, fontSizePt, fontWeight, maxWidthPt } = params;
  const lineHeightPt = Math.ceil(fontSizePt * 1.7);
  const ctx =
    typeof document !== "undefined" ? getMeasureContext(fontSizePt, fontWeight) : null;

  if (!ctx) {
    return {
      lines: [text],
      widthPt: Math.min(maxWidthPt, text.length * fontSizePt * 0.65),
      heightPt: lineHeightPt,
      lineHeightPt,
    };
  }

  const lines = wrapTextByWidth(text, maxWidthPt, (s) => ctx.measureText(s).width);
  const maxMeasured = Math.max(
    1,
    ...lines.map((line) => Math.ceil(ctx.measureText(line).width)),
  );
  return {
    lines,
    widthPt: Math.min(maxWidthPt, maxMeasured),
    heightPt: lines.length * lineHeightPt,
    lineHeightPt,
  };
}

function resolveCssColor(rawColor: unknown, fallback = "#0f172a"): string {
  if (Array.isArray(rawColor) && rawColor.length >= 3) {
    return `rgb(${rawColor[0]}, ${rawColor[1]}, ${rawColor[2]})`;
  }
  if (typeof rawColor === "number") {
    return `rgb(${rawColor}, ${rawColor}, ${rawColor})`;
  }
  if (typeof rawColor === "string" && rawColor.trim()) {
    return rawColor;
  }
  return fallback;
}

function resolveAlign(halign: unknown): "left" | "center" | "right" {
  if (halign === "center" || halign === "right") return halign;
  return "left";
}

function drawShapedText(
  doc: jsPDF,
  text: string,
  x: number,
  baselineY: number,
  opts: {
    fontSizePt: number;
    fontWeight?: "400" | "700";
    colorRgb: [number, number, number];
    maxWidthPt: number;
    align?: "left" | "right";
  },
): number {
  const { fontSizePt, fontWeight = "400", colorRgb, maxWidthPt, align = "left" } = opts;

  if (!needsComplexTextShaping(text)) {
    doc.setFont("helvetica", fontWeight === "700" ? "bold" : "normal");
    doc.setFontSize(fontSizePt);
    doc.setTextColor(colorRgb[0], colorRgb[1], colorRgb[2]);
    if (align === "right") {
      doc.text(text, x, baselineY, { align: "right" });
    } else {
      doc.text(text, x, baselineY);
    }
    return baselineY + fontSizePt * 1.15;
  }

  const measured = measureShapedText({
    text,
    fontSizePt,
    fontWeight,
    maxWidthPt,
  });
  const color = `rgb(${colorRgb[0]}, ${colorRgb[1]}, ${colorRgb[2]})`;
  const rendered = renderLinesToPng({
    lines: measured.lines,
    fontSizePt,
    fontWeight,
    color,
    align: "left",
    widthPt: measured.widthPt,
    lineHeightPt: measured.lineHeightPt,
  });

  if (rendered) {
    const drawX = align === "right" ? x - rendered.widthPt : x;
    const topY = baselineY - fontSizePt * 1.1;
    doc.addImage(
      rendered.dataUrl,
      "PNG",
      drawX,
      topY,
      rendered.widthPt,
      rendered.heightPt,
      undefined,
      "FAST",
    );
    return topY + rendered.heightPt;
  }

  doc.setFontSize(fontSizePt);
  doc.setTextColor(colorRgb[0], colorRgb[1], colorRgb[2]);
  doc.text(text, x, baselineY, align === "right" ? { align: "right" } : undefined);
  return baselineY + fontSizePt * 1.15;
}

interface PendingCellDraw {
  lines: string[];
  fontSizePt: number;
  fontWeight: "400" | "700";
  color: string;
  align: "left" | "center" | "right";
  widthPt: number;
  heightPt: number;
  lineHeightPt: number;
}

function drawKeyValueRow(
  doc: jsPDF,
  y: number,
  leftX: number,
  rightX: number,
  label: string,
  value: string,
  opts?: { boldValue?: boolean; valueColor?: [number, number, number] },
): number {
  drawShapedText(doc, label, leftX, y, {
    fontSizePt: 7.5,
    fontWeight: "400",
    colorRgb: [100, 116, 139],
    maxWidthPt: 140,
    align: "left",
  });
  drawShapedText(doc, value, rightX, y, {
    fontSizePt: 7.5,
    fontWeight: opts?.boldValue ? "700" : "400",
    colorRgb: opts?.valueColor ?? [15, 23, 42],
    maxWidthPt: 185,
    align: "right",
  });
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(leftX, y + 3, rightX, y + 3);
  return y + 11.5;
}

export interface CompanyReportPdfParams {
  companyName: string;
  periodLabel: string;
  branchLabel?: string;
  summaries: ReportEmployeeSummary[];
  lang?: AppLanguage;
  companyLogoUrl?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyCode?: string | null;
  startDate?: Date;
  endDate?: Date;
}

export async function buildCompanyReportPdfBlob(
  params: CompanyReportPdfParams,
): Promise<{ blob: Blob; filename: string; file: File }> {
  const {
    companyName,
    periodLabel,
    branchLabel,
    summaries,
    lang = "en",
    companyLogoUrl,
    companyAddress,
    companyPhone,
    companyCode,
    startDate,
    endDate,
  } = params;

  await ensurePdfFontsLoaded();
  const logoImg = await loadLogoPng(companyLogoUrl);

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const isKm = lang === "km";
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 24;
  const contentRight = pageWidth - margin;
  const formattedPeriod = formatHeaderPeriod(startDate, endDate, periodLabel);

  const employeesToRender = summaries.length > 0 ? summaries : [];

  employeesToRender.forEach((emp, empIdx) => {
    if (empIdx > 0) doc.addPage();

    // 1 & 2. Company Header Block
    drawCompanyHeaderBlock(doc, {
      logoImg,
      companyName,
      companyAddress,
      companyPhone,
      companyCode,
      reportTitle: isKm ? "របាយការណ៍វត្តមាន" : "ATTENDANCE REPORT",
      periodText: `${isKm ? `កាលបរិច្ឆេទ៖ ${formattedPeriod}` : `For period: ${formattedPeriod}`}${branchLabel ? ` · ${branchLabel}` : ""}`,
      margin,
      contentRight,
      brandMaxWidthPt: 290,
      titleMaxWidthPt: 340,
    });

    // 3. Right Side: EMPLOYEE DETAILS & ATTENDANCE SUMMARY Blocks
    const panelLeftX = Math.max(margin + 320, pageWidth - margin - 335);
    let rightY = 62;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(11, 57, 84);
    drawShapedText(
      doc,
      isKm ? "ព័ត៌មានបុគ្គលិក" : "EMPLOYEE DETAILS",
      panelLeftX,
      rightY,
      {
        fontSizePt: 8.5,
        fontWeight: "700",
        colorRgb: [11, 57, 84],
        maxWidthPt: 200,
      },
    );
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(panelLeftX, rightY + 3, contentRight, rightY + 3);
    rightY += 13;

    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ឈ្មោះបុគ្គលិក" : "Employee Name",
      emp.name,
      { boldValue: true },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "អត្តលេខ" : "Employee ID",
      emp.staffId || "--",
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ផ្នែក" : "Department",
      emp.departmentName || "--",
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "តួនាទី" : "Position",
      emp.positionName || "--",
    );
    if (emp.branchName && emp.branchName !== "--") {
      rightY = drawKeyValueRow(
        doc,
        rightY,
        panelLeftX,
        contentRight,
        isKm ? "សាខា" : "Branch",
        emp.branchName,
      );
    }

    rightY += 6;
    drawShapedText(
      doc,
      isKm ? "សង្ខេបវត្តមាន" : "ATTENDANCE SUMMARY",
      panelLeftX,
      rightY,
      {
        fontSizePt: 8.5,
        fontWeight: "700",
        colorRgb: [11, 57, 84],
        maxWidthPt: 220,
      },
    );
    doc.setDrawColor(203, 213, 225);
    doc.line(panelLeftX, rightY + 3, contentRight, rightY + 3);
    rightY += 13;

    const unitDays = isKm ? "ថ្ងៃ" : "Days";
    const unitShifts = isKm ? "វេន" : "Shifts";
    const unitTimes = isKm ? "ដង" : "Times";
    const unitMin = isKm ? "នាទី" : "min";
    const unitHours = isKm ? "ម៉ោង" : "Hours";

    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ថ្ងៃធ្វើការ" : "Working Days",
      `${emp.workingDays} ${unitDays}`,
      { boldValue: true },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "វត្តមាន (ទាន់ពេល)" : "Present (On-Time)",
      `${emp.onTimeShiftCount} ${unitShifts}`,
      { boldValue: true },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ថ្ងៃអវត្តមាន" : "Absent Days",
      `${emp.absentCount} ${unitDays}`,
      {
        valueColor: emp.absentCount > 0 ? [220, 38, 38] : [15, 23, 42],
      },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ថ្ងៃច្បាប់" : "Leave Days",
      `${emp.leaveCount} ${unitDays}`,
      {
        valueColor: emp.leaveCount > 0 ? [217, 119, 6] : [15, 23, 42],
      },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ចំនួនដងយឺត" : "Late Time",
      `${emp.lateCount} ${unitTimes}`,
      { valueColor: emp.lateCount > 0 ? [217, 119, 6] : [15, 23, 42] },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "នាទីយឺត" : "Late minute",
      `${emp.lateMinutes} ${unitMin}`,
      { valueColor: emp.lateMinutes > 0 ? [217, 119, 6] : [15, 23, 42] },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ចំនួនដងចូលមុន" : "Early Times",
      `${emp.earlyTimes} ${unitTimes}`,
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "នាទីចូលមុន" : "Early Minutes",
      `${emp.earlyMinutes} ${unitMin}`,
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ចំនួនដងចេញមុន" : "Depart Early Time",
      `${emp.earlyOutCount} ${unitTimes}`,
      { valueColor: emp.earlyOutCount > 0 ? [220, 38, 38] : [15, 23, 42] },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "នាទីចេញមុន" : "Depart Early minutes",
      `${emp.earlyOutMinutes} ${unitMin}`,
      { valueColor: emp.earlyOutMinutes > 0 ? [220, 38, 38] : [15, 23, 42] },
    );
    rightY = drawKeyValueRow(
      doc,
      rightY,
      panelLeftX,
      contentRight,
      isKm ? "ម៉ោងថែមម៉ោង" : "OT Hour",
      `${emp.otHours} ${unitHours}`,
    );

    // 4. Main Chronological Grid Table (matching grouped header + crisp black borders)
    const maxShifts = Math.max(2, emp.maxDayShifts || 1);
    const logByYmd = new Map<string, ReportDailyLog>(
      emp.dailyLogs.map((l) => [l.dateYmd, l]),
    );

    const allDates =
      startDate && endDate
        ? enumerateDates(startDate, endDate)
        : emp.dailyLogs.map((l) => l.date);

    const headRow1: RowInput = [
      { content: isKm ? "ថ្ងៃ" : "Day", rowSpan: 2, styles: { valign: "middle" } },
      { content: isKm ? "កាលបរិច្ឆេទ" : "Date", rowSpan: 2, styles: { valign: "middle" } },
      {
        content: isKm ? "កាលវិភាគ" : "Time Table",
        colSpan: maxShifts * 2,
        styles: { halign: "center", valign: "middle" },
      },
      { content: isKm ? "អវត្តមាន" : "Absence", styles: { halign: "center" } },
      { content: isKm ? "ច្បាប់" : "Leave", styles: { halign: "center" } },
      { content: isKm ? "យឺត" : "Late", styles: { halign: "center" } },
      { content: isKm ? "ចូលមុន" : "Early", styles: { halign: "center" } },
      { content: isKm ? "ចេញមុន" : "Depart Early", styles: { halign: "center" } },
      { content: isKm ? "ថែមម៉ោង" : "OT", styles: { halign: "center" } },
      {
        content: isKm ? "ចំណាំ" : "Remark",
        rowSpan: 2,
        styles: { valign: "middle", halign: "center" },
      },
    ];

    const shiftSubHeaders: string[] = [];
    for (let s = 1; s <= maxShifts; s++) {
      shiftSubHeaders.push(`Check-in(${s})`, `Check-out(${s})`);
    }
    const headRow2: RowInput = [
      ...shiftSubHeaders,
      isKm ? "ថ្ងៃ" : "Day",
      isKm ? "ថ្ងៃ" : "Day",
      isKm ? "នាទី" : "Minute",
      isKm ? "នាទី" : "Minute",
      isKm ? "នាទី" : "Minute",
      isKm ? "ម៉ោង" : "Hour",
    ];

    const bodyRows: RowInput[] = allDates.map((d) => {
      const ymd = toYmd(d);
      const log = logByYmd.get(ymd);
      const shiftCells: string[] = [];
      for (let s = 0; s < maxShifts; s++) {
        const sc = log?.shiftCells[s];
        shiftCells.push(
          formatShiftCellForPdf(sc?.checkInText),
          formatShiftCellForPdf(sc?.checkOutText),
        );
      }

      return [
        formatShortSheetDay(d, isKm),
        formatShortSheetDate(d),
        ...shiftCells,
        log && log.absentDayValue > 0 ? String(log.absentDayValue) : "",
        log && log.leaveDayValue > 0 ? String(log.leaveDayValue) : "",
        log && log.lateMinutes > 0 ? String(log.lateMinutes) : "",
        log && log.earlyInMinutes > 0 ? String(log.earlyInMinutes) : "",
        log && log.earlyOutMinutes > 0 ? String(log.earlyOutMinutes) : "",
        log && log.otHoursValue > 0 ? String(log.otHoursValue) : "",
        log?.remark ?? "",
      ];
    });

    const remarkColIndex = 2 + maxShifts * 2 + 6;
    const printableWidth = pageWidth - margin * 2;
    const dayColW = 24;
    const dateColW = 38;
    const metricColW = 36;
    const remarkColW = 128;
    const shiftColW = Math.max(
      46,
      Math.floor(
        (printableWidth - dayColW - dateColW - metricColW * 6 - remarkColW) /
          (maxShifts * 2),
      ),
    );
    const dynamicColStyles: Record<
      number,
      { cellWidth?: number; halign?: "left" | "center" | "right" }
    > = {
      0: { cellWidth: dayColW, halign: "center" },
      1: { cellWidth: dateColW, halign: "center" },
      [remarkColIndex]: { cellWidth: remarkColW, halign: "left" },
    };
    for (let s = 0; s < maxShifts * 2; s++) {
      dynamicColStyles[2 + s] = { cellWidth: shiftColW, halign: "center" };
    }
    for (let m = 0; m < 6; m++) {
      dynamicColStyles[2 + maxShifts * 2 + m] = {
        cellWidth: metricColW,
        halign: "center",
      };
    }

    const shapedHooks = createShapedTableHooks(doc, {
      fallbackFontSize: 6.5,
      fallbackPadding: 2.5,
      getMaxWidthPt: (colIndex, isHeader) =>
        colIndex === remarkColIndex ? 110 : isHeader ? 65 : 78,
    });

    autoTable(doc, {
      startY: rightY + 8,
      margin: { left: margin, right: margin, bottom: 20 },
      head: [headRow1, headRow2],
      body: bodyRows,
      theme: "grid",
      styles: {
        fontSize: 6.5,
        cellPadding: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5 },
        valign: "middle",
        halign: "center",
        lineColor: [71, 85, 105],
        lineWidth: 0.4,
        textColor: [15, 23, 42],
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: "bold",
        fontSize: 6.8,
        lineColor: [51, 65, 85],
        lineWidth: 0.5,
      },
      columnStyles: dynamicColStyles,
      didParseCell: shapedHooks.didParseCell,
      didDrawCell: shapedHooks.didDrawCell,
    });
  });

  if (employeesToRender.length === 0) {
    drawShapedText(doc, `${companyName} — ${periodLabel}`, margin, 42, {
      fontSizePt: 13,
      fontWeight: "700",
      colorRgb: [11, 57, 84],
      maxWidthPt: 700,
    });
  }

  const fileSuffix =
    employeesToRender.length === 1
      ? `${employeesToRender[0].name.replace(/\s+/g, "_")}_Attendance_Report.pdf`
      : "Attendance_Report.pdf";
  const filename = buildSafeReportFilename(companyName, fileSuffix);
  const blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });
  return { blob, filename, file };
}

function drawCompanyHeaderBlock(
  doc: jsPDF,
  opts: {
    logoImg: { dataUrl: string; width: number; height: number } | null;
    companyName: string;
    companyAddress?: string | null;
    companyPhone?: string | null;
    companyCode?: string | null;
    reportTitle: string;
    periodText: string;
    margin: number;
    contentRight: number;
    brandMaxWidthPt: number;
    titleMaxWidthPt: number;
  },
): number {
  let leftCursorY = 30;
  if (opts.logoImg) {
    const scale = Math.min(100 / opts.logoImg.width, 30 / opts.logoImg.height);
    const drawW = Math.max(12, opts.logoImg.width * scale);
    const drawH = Math.max(12, opts.logoImg.height * scale);
    doc.addImage(opts.logoImg.dataUrl, "PNG", opts.margin, 22, drawW, drawH, undefined, "FAST");
    leftCursorY = 22 + drawH + 12;
  }

  leftCursorY = drawShapedText(doc, opts.companyName.toUpperCase(), opts.margin, leftCursorY, {
    fontSizePt: 10,
    fontWeight: "700",
    colorRgb: [28, 42, 57],
    maxWidthPt: opts.brandMaxWidthPt,
  });
  if (opts.companyAddress?.trim()) {
    leftCursorY = drawShapedText(doc, opts.companyAddress.trim(), opts.margin, leftCursorY + 1, {
      fontSizePt: 8,
      fontWeight: "400",
      colorRgb: [71, 85, 105],
      maxWidthPt: opts.brandMaxWidthPt,
    });
  }
  const contactParts = [
    opts.companyPhone ? `Tel: ${opts.companyPhone}` : "",
    opts.companyCode ? `Code: ${opts.companyCode}` : "",
  ].filter(Boolean);
  if (contactParts.length > 0) {
    leftCursorY = drawShapedText(doc, contactParts.join(" · "), opts.margin, leftCursorY + 1, {
      fontSizePt: 8,
      fontWeight: "400",
      colorRgb: [71, 85, 105],
      maxWidthPt: opts.brandMaxWidthPt,
    });
  }

  drawShapedText(doc, opts.reportTitle, opts.contentRight, 32, {
    fontSizePt: 13.5,
    fontWeight: "700",
    colorRgb: [11, 57, 84],
    maxWidthPt: opts.titleMaxWidthPt,
    align: "right",
  });
  drawShapedText(doc, opts.periodText, opts.contentRight, 45, {
    fontSizePt: 8.5,
    fontWeight: "400",
    colorRgb: [0, 119, 145],
    maxWidthPt: opts.titleMaxWidthPt,
    align: "right",
  });

  return leftCursorY;
}

function createShapedTableHooks(
  doc: jsPDF,
  opts: {
    fallbackFontSize: number;
    fallbackPadding: number;
    getMaxWidthPt: (colIndex: number, isHeader: boolean) => number;
    beforeParseCell?: Parameters<typeof autoTable>[1]["didParseCell"];
  },
) {
  const pendingCells = new WeakMap<object, PendingCellDraw>();
  const didParseCell: NonNullable<Parameters<typeof autoTable>[1]["didParseCell"]> = (data) => {
    opts.beforeParseCell?.(data);
    const rawText = Array.isArray(data.cell.text)
      ? data.cell.text.join(" ")
      : String(data.cell.raw ?? "");
    if (!needsComplexTextShaping(rawText)) return;

    const isHeader = data.section === "head";
    const fontSizePt = Number(data.cell.styles.fontSize ?? opts.fallbackFontSize);
    const fontWeight: "400" | "700" =
      isHeader || data.cell.styles.fontStyle === "bold" ? "700" : "400";
    const maxWidthPt = opts.getMaxWidthPt(data.column.index, isHeader);
    const measured = measureShapedText({ text: rawText, fontSizePt, fontWeight, maxWidthPt });
    data.cell.styles.minCellHeight = Math.max(
      data.cell.styles.minCellHeight ?? 0,
      measured.heightPt + opts.fallbackPadding * 1.5,
    );
    pendingCells.set(data.cell, {
      lines: measured.lines,
      fontSizePt,
      fontWeight,
      color: resolveCssColor(data.cell.styles.textColor, isHeader ? "#ffffff" : "#0f172a"),
      align: resolveAlign(data.cell.styles.halign),
      widthPt: measured.widthPt,
      heightPt: measured.heightPt,
      lineHeightPt: measured.lineHeightPt,
    });
    data.cell.text = [""];
  };

  const didDrawCell: NonNullable<Parameters<typeof autoTable>[1]["didDrawCell"]> = (data) => {
    const pending = pendingCells.get(data.cell);
    if (!pending) return;
    const rendered = renderLinesToPng({
      lines: pending.lines,
      fontSizePt: pending.fontSizePt,
      fontWeight: pending.fontWeight,
      color: pending.color,
      align: pending.align,
      widthPt: pending.widthPt,
      lineHeightPt: pending.lineHeightPt,
    });
    if (!rendered) return;
    const padLeft =
      typeof data.cell.padding === "function" ? data.cell.padding("left") : opts.fallbackPadding;
    const padRight =
      typeof data.cell.padding === "function" ? data.cell.padding("right") : opts.fallbackPadding;
    const availW = Math.max(4, data.cell.width - padLeft - padRight);
    const scaleDown = rendered.widthPt > availW ? availW / rendered.widthPt : 1;
    const drawW = rendered.widthPt * scaleDown;
    const drawH = rendered.heightPt * scaleDown;
    const drawX =
      pending.align === "center"
        ? data.cell.x + (data.cell.width - drawW) / 2
        : pending.align === "right"
          ? data.cell.x + data.cell.width - padRight - drawW
          : data.cell.x + padLeft;
    const drawY = data.cell.y + Math.max(1, (data.cell.height - drawH) / 2);
    doc.addImage(rendered.dataUrl, "PNG", drawX, drawY, drawW, drawH, undefined, "FAST");
  };

  return { didParseCell, didDrawCell };
}

export async function exportCompanyReportPdf(params: CompanyReportPdfParams) {
  const { blob, filename } = await buildCompanyReportPdfBlob(params);
  triggerBlobDownload(blob, filename);
}

/**
 * Exports a concise Company-Wide Employee Attendance Summary PDF (one consolidated
 * multi-employee summary table across all metrics + totals row) with Khmer shaping.
 */
export async function buildCompanySummaryPdfBlob(
  params: CompanyReportPdfParams,
): Promise<{ blob: Blob; filename: string; file: File }> {
  const {
    companyName,
    periodLabel,
    branchLabel,
    summaries,
    lang = "en",
    companyLogoUrl,
    companyAddress,
    companyPhone,
    companyCode,
    startDate,
    endDate,
  } = params;

  await ensurePdfFontsLoaded();
  const logoImg = await loadLogoPng(companyLogoUrl);

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const isKm = lang === "km";
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 24;
  const contentRight = pageWidth - margin;
  const formattedPeriod = formatHeaderPeriod(startDate, endDate, periodLabel);

  const leftCursorY = drawCompanyHeaderBlock(doc, {
    logoImg,
    companyName,
    companyAddress,
    companyPhone,
    companyCode,
    reportTitle: isKm ? "របាយការណ៍សង្ខេបវត្តមាន" : "ATTENDANCE SUMMARY REPORT",
    periodText: `${isKm ? `កាលបរិច្ឆេទ៖ ${formattedPeriod}` : `For period: ${formattedPeriod}`}${branchLabel ? ` · ${branchLabel}` : ""}`,
    margin,
    contentRight,
    brandMaxWidthPt: 340,
    titleMaxWidthPt: 380,
  });

  drawShapedText(
    doc,
    isKm ? `បុគ្គលិកសរុប៖ ${summaries.length} នាក់` : `Employees: ${summaries.length}`,
    contentRight,
    57,
    {
      fontSizePt: 8,
      fontWeight: "700",
      colorRgb: [71, 85, 105],
      maxWidthPt: 220,
      align: "right",
    },
  );

  const headers = isKm
    ? [
        "#",
        "បុគ្គលិក",
        "អត្តលេខ",
        "ផ្នែក",
        "សាខា",
        "ថ្ងៃធ្វើការ",
        "វត្តមាន",
        "យឺត",
        "ចូលមុន",
        "ចេញមុន",
        "អវត្តមាន",
        "ច្បាប់",
        "ថែមម៉ោង",
        "ម៉ោងធ្វើការ",
        "ពិន្ទុ",
      ]
    : [
        "#",
        "Employee",
        "Staff ID",
        "Department",
        "Branch",
        "Work Days",
        "Present",
        "Late",
        "Early In",
        "D/E",
        "Absent",
        "Leave",
        "OT (h)",
        "Worked (h)",
        "Rating",
      ];

  const totalWorkingDays = summaries.reduce((a, s) => a + s.workingDays, 0);
  const totalPresent = summaries.reduce((a, s) => a + s.presentDays, 0);
  const totalLate = summaries.reduce((a, s) => a + s.lateCount, 0);
  const totalLateMin = summaries.reduce((a, s) => a + s.lateMinutes, 0);
  const totalEarly = summaries.reduce((a, s) => a + s.earlyTimes, 0);
  const totalEarlyMin = summaries.reduce((a, s) => a + s.earlyMinutes, 0);
  const totalDe = summaries.reduce((a, s) => a + s.earlyOutCount, 0);
  const totalDeMin = summaries.reduce((a, s) => a + s.earlyOutMinutes, 0);
  const totalAbsent = summaries.reduce((a, s) => a + s.absentCount, 0);
  const totalLeave = Math.round(summaries.reduce((a, s) => a + s.leaveCount, 0) * 1000) / 1000;
  const totalOt = Math.round(summaries.reduce((a, s) => a + s.otHours, 0) * 100) / 100;
  const totalWorked = Math.round(summaries.reduce((a, s) => a + s.totalWorkedHours, 0) * 100) / 100;

  const body: RowInput[] = [
    ...summaries.map((s, i) => [
      i + 1,
      s.name,
      s.staffId || "-",
      s.departmentName || "-",
      s.branchName || "-",
      s.workingDays,
      `${s.presentDays} (${s.onTimeShiftCount}sh)`,
      `${s.lateCount} (${s.lateMinutes}m)`,
      `${s.earlyTimes} (${s.earlyMinutes}m)`,
      `${s.earlyOutCount} (${s.earlyOutMinutes}m)`,
      s.absentCount,
      s.leaveCount,
      s.otHours,
      s.totalWorkedHours,
      `${s.ratingStar.toFixed(1)} (${s.compliancePct}%)`,
    ]),
    [
      { content: isKm ? "សរុប" : "TOTAL", colSpan: 5, styles: { fontStyle: "bold", halign: "right" } },
      totalWorkingDays,
      totalPresent,
      `${totalLate} (${totalLateMin}m)`,
      `${totalEarly} (${totalEarlyMin}m)`,
      `${totalDe} (${totalDeMin}m)`,
      totalAbsent,
      totalLeave,
      totalOt,
      totalWorked,
      "--",
    ],
  ];

  const shapedHooks = createShapedTableHooks(doc, {
    fallbackFontSize: 7.5,
    fallbackPadding: 4,
    getMaxWidthPt: (colIndex) =>
      colIndex === 1 ? 96 : colIndex === 3 ? 66 : colIndex === 4 ? 62 : 56,
    beforeParseCell(data) {
      if (data.row.index === body.length - 1 && data.section === "body") {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  autoTable(doc, {
    startY: Math.max(82, leftCursorY + 14),
    margin: { left: margin, right: margin, bottom: 24 },
    head: [headers],
    body,
    theme: "grid",
    styles: {
      fontSize: 7.5,
      cellPadding: 4,
      valign: "middle",
      halign: "center",
      lineColor: [203, 213, 225],
      lineWidth: 0.4,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [26, 43, 76],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 7.8,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { halign: "left", cellWidth: 96 },
      3: { halign: "left", cellWidth: 66 },
      4: { halign: "left", cellWidth: 62 },
    },
    didParseCell: shapedHooks.didParseCell,
    didDrawCell: shapedHooks.didDrawCell,
  });

  const filename = buildSafeReportFilename(companyName, "Attendance_Summary.pdf");
  const blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });
  return { blob, filename, file };
}

export async function exportCompanySummaryPdf(params: CompanyReportPdfParams) {
  const { blob, filename } = await buildCompanySummaryPdfBlob(params);
  triggerBlobDownload(blob, filename);
}
