export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export interface ParsedTime {
  hour: number;
  minute: number;
}

const TIME_PATTERN = /^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(?:([AaPp])\.?\s*(?:[Mm]\.?)?)?$/;

export function parseStoredTime(value?: string | null): ParsedTime | null {
  if (!value) return null;
  const cleaned = value
    .trim()
    .replaceAll("ព្រឹក", "AM")
    .replaceAll("ល្ងាច", "PM")
    .replace(/\s+/g, " ");
  const m = TIME_PATTERN.exec(cleaned);
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const minute = parseInt(m[2], 10);
  const marker = m[3]?.toUpperCase();
  if (minute > 59) return null;
  if (marker) {
    if (hour < 1 || hour > 12) return null;
    if (marker === "P" && hour < 12) hour += 12;
    if (marker === "A" && hour === 12) hour = 0;
  } else if (hour > 23) {
    return null;
  }
  return { hour, minute };
}

export function formatTimeForStorage(time: ParsedTime): string {
  const period = time.hour >= 12 ? "PM" : "AM";
  const h12 = time.hour % 12 === 0 ? 12 : time.hour % 12;
  return `${String(h12).padStart(2, "0")}:${String(time.minute).padStart(2, "0")} ${period}`;
}

export function normalizeStoredTime(value?: string | null): string | undefined {
  if (value === undefined || value === null) return undefined;
  const parsed = parseStoredTime(value);
  return parsed ? formatTimeForStorage(parsed) : value;
}

export function to24HourInput(value?: string | null): string {
  const parsed = parseStoredTime(value);
  if (!parsed) return "";
  return `${String(parsed.hour).padStart(2, "0")}:${String(parsed.minute).padStart(2, "0")}`;
}

export function from24HourInput(value: string): string {
  const parsed = parseStoredTime(value);
  return parsed ? formatTimeForStorage(parsed) : value;
}

export function parseScheduledDateTime(timeStr: string | undefined | null, baseDate: Date): Date | null {
  const parsed = parseStoredTime(timeStr);
  if (!parsed) return null;
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    parsed.hour,
    parsed.minute,
    0,
    0,
  );
}

export function minutesBetweenTimes(startStr?: string | null, endStr?: string | null, date = new Date()): number {
  const s = parseScheduledDateTime(startStr, date);
  const e = parseScheduledDateTime(endStr, date);
  if (!s || !e) return 0;
  let endMs = e.getTime();
  if (endMs < s.getTime()) {
    // Handle overnight shifts (e.g. 08:00 PM -> 05:00 AM next day)
    endMs += 24 * 60 * 60 * 1000;
  }
  return Math.max(0, Math.round((endMs - s.getTime()) / 60000));
}

export function timeSlotOverlapIntervals(
  startStr?: string | null,
  endStr?: string | null,
): Array<[number, number]> {
  const start = parseStoredTime(startStr);
  const end = parseStoredTime(endStr);
  if (!start || !end) return [];
  const sMin = start.hour * 60 + start.minute;
  const eMin = end.hour * 60 + end.minute;
  if (eMin === sMin) return [[sMin, eMin]];
  if (eMin > sMin) return [[sMin, eMin]];
  return [
    [sMin, 1440],
    [0, eMin],
  ];
}

export function doTimeSlotsOverlap(
  aStart?: string | null,
  aEnd?: string | null,
  bStart?: string | null,
  bEnd?: string | null,
): boolean {
  const ivA = timeSlotOverlapIntervals(aStart, aEnd);
  const ivB = timeSlotOverlapIntervals(bStart, bEnd);
  for (const [s1, e1] of ivA) {
    for (const [s2, e2] of ivB) {
      if (s1 < e2 && s2 < e1) return true;
    }
  }
  return false;
}

export function formatPhoneCambodia(raw: string): string {
  let cleaned = raw.replace(/[^\d+]/g, "").trim();
  if (cleaned.startsWith("0")) {
    cleaned = `+855${cleaned.slice(1)}`;
  } else if (cleaned.startsWith("855")) {
    cleaned = `+${cleaned}`;
  } else if (!cleaned.startsWith("+")) {
    cleaned = `+855${cleaned}`;
  }
  return cleaned;
}

export function isSameDay(a?: Date | null, b?: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatDateDisplay(d?: Date | null, lang: "en" | "km" = "en"): string {
  if (!d) return "--";
  return new Intl.DateTimeFormat(lang === "km" ? "km-KH" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

/**
 * Formats with Intl but forces the day period to Latin "AM"/"PM" — the km-KH
 * locale otherwise renders it as "ព្រឹក"/"ល្ងាច".
 */
export function formatWithLatinDayPeriod(
  d: Date,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(locale, { ...options, hour12: true })
    .formatToParts(d)
    .map((p) => (p.type === "dayPeriod" ? (d.getHours() >= 12 ? "PM" : "AM") : p.value))
    .join("");
}

export function formatDateTimeDisplay(d?: Date | null, lang: "en" | "km" = "en"): string {
  if (!d) return "--";
  return formatWithLatinDayPeriod(d, lang === "km" ? "km-KH" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTimeDisplay(d?: Date | null): string {
  if (!d) return "--:--";
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

interface QuillOp {
  insert?: string | Record<string, unknown>;
  attributes?: Record<string, unknown>;
}

/**
 * Renders Quill Delta JSON (saved by mobile Flutter Quill), HTML, or plain text
 * safely into clean HTML for viewing/editing.
 */
export function quillOrTextToHtml(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("<")) return trimmed;

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as QuillOp[] | { ops?: QuillOp[] };
      const ops: QuillOp[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.ops)
          ? parsed.ops
          : [];
      if (ops.length > 0) {
        let html = "";
        let currentLine = "";
        let inUl = false;
        let inOl = false;

        const closeLists = () => {
          if (inUl) {
            html += "</ul>";
            inUl = false;
          }
          if (inOl) {
            html += "</ol>";
            inOl = false;
          }
        };

        const flushLine = (attrs?: Record<string, unknown>) => {
          const list = attrs?.list;
          const header = attrs?.header;
          const blockquote = attrs?.blockquote;
          const content = currentLine || "<br/>";
          currentLine = "";

          if (list === "bullet") {
            if (inOl) {
              html += "</ol>";
              inOl = false;
            }
            if (!inUl) {
              html += "<ul>";
              inUl = true;
            }
            html += `<li>${content}</li>`;
          } else if (list === "ordered") {
            if (inUl) {
              html += "</ul>";
              inUl = false;
            }
            if (!inOl) {
              html += "<ol>";
              inOl = true;
            }
            html += `<li>${content}</li>`;
          } else {
            closeLists();
            if (typeof header === "number" && header >= 1 && header <= 3) {
              html += `<h${header}>${content}</h${header}>`;
            } else if (blockquote) {
              html += `<blockquote>${content}</blockquote>`;
            } else {
              html += `<p>${content}</p>`;
            }
          }
        };

        for (const op of ops) {
          if (typeof op.insert !== "string") continue;
          const parts = op.insert.split("\n");
          for (let i = 0; i < parts.length; i++) {
            let chunk = escapeHtml(parts[i]);
            if (chunk) {
              const a = op.attributes ?? {};
              if (a.bold) chunk = `<strong>${chunk}</strong>`;
              if (a.italic) chunk = `<em>${chunk}</em>`;
              if (a.underline) chunk = `<u>${chunk}</u>`;
              if (a.strike) chunk = `<s>${chunk}</s>`;
              if (typeof a.link === "string") {
                const safeHref = a.link.startsWith("http") ? escapeHtml(a.link) : "#";
                chunk = `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="underline text-blue-600 dark:text-blue-400">${chunk}</a>`;
              }
              currentLine += chunk;
            }
            if (i < parts.length - 1) {
              flushLine(op.attributes);
            }
          }
        }
        if (currentLine) flushLine();
        closeLists();
        return html;
      }
    } catch {
      // Fallback to plain text
    }
  }

  return trimmed
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

/**
 * Strips Quill Delta JSON or HTML tags into plain preview text.
 */
export function stripRichText(raw?: string | null): string {
  if (!raw) return "";
  const html = quillOrTextToHtml(raw);
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Converts TipTap HTML output to a Quill Delta JSON string so mobile apps
 * using flutter_quill can parse announcements edited on Web cleanly.
 */
export function htmlToQuillDeltaJson(html: string): string {
  if (typeof DOMParser === "undefined") {
    return JSON.stringify([{ insert: `${stripRichText(html)}\n` }]);
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const ops: QuillOp[] = [];

  const walkInline = (node: Node, marks: Record<string, unknown> = {}) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent ?? "";
      if (txt) {
        ops.push(
          Object.keys(marks).length > 0 ? { insert: txt, attributes: { ...marks } } : { insert: txt },
        );
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const nextMarks = { ...marks };
    if (tag === "strong" || tag === "b") nextMarks.bold = true;
    if (tag === "em" || tag === "i") nextMarks.italic = true;
    if (tag === "u") nextMarks.underline = true;
    if (tag === "s" || tag === "del") nextMarks.strike = true;
    if (tag === "a" && el.getAttribute("href")) nextMarks.link = el.getAttribute("href");
    if (tag === "br") {
      ops.push({ insert: "\n" });
      return;
    }
    el.childNodes.forEach((child) => walkInline(child, nextMarks));
  };

  doc.body.childNodes.forEach((node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      walkInline(node);
      return;
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      const listType = tag === "ul" ? "bullet" : "ordered";
      el.querySelectorAll(":scope > li").forEach((li) => {
        walkInline(li);
        ops.push({ insert: "\n", attributes: { list: listType } });
      });
    } else if (tag === "h1" || tag === "h2" || tag === "h3") {
      walkInline(el);
      ops.push({ insert: "\n", attributes: { header: parseInt(tag[1], 10) } });
    } else if (tag === "blockquote") {
      walkInline(el);
      ops.push({ insert: "\n", attributes: { blockquote: true } });
    } else {
      walkInline(el);
      ops.push({ insert: "\n" });
    }
  });

  if (ops.length === 0) {
    ops.push({ insert: "\n" });
  }
  return JSON.stringify(ops);
}
