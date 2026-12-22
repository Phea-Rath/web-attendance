"use client";

import React from "react";
import { cn } from "@/lib/utils/time";
import { useI18n } from "@/providers/I18nProvider";

/** Raw status words (as stored, any case / separator) and their message keys. */
const STATUS_KEYS: Record<string, string> = {
  approved: "approved",
  pending: "pending",
  rejected: "rejected",
  late: "late",
  ontime: "onTime",
  present: "present",
  absent: "absent",
  leave: "leave",
  onleave: "leave",
  overtime: "overtime",
  ot: "overtime",
  outofoffice: "outOfOffice",
  ooo: "outOfOffice",
  earlyout: "earlyOut",
  active: "statusActive",
  inactive: "statusInactive",
  expired: "statusExpired",
  completed: "statusCompleted",
  meeting: "statusMeeting",
  event: "statusEvent",
  birthday: "statusBirthday",
  holiday: "holiday",
  cancelled: "statusCancelled",
  canceled: "statusCancelled",
  linked: "linked",
  published: "statusPublished",
  draft: "statusDraft",
  accepted: "statusAccepted",
  accept: "statusAccepted",
  declined: "statusDeclined",
  abnormal: "statusAbnormal",
  offline: "statusOffline",
};

export type BadgeTone = "green" | "orange" | "red" | "blue" | "navy" | "gold" | "neutral";

export function inferStatusTone(status?: string | null): BadgeTone {
  const s = (status ?? "").trim().toLowerCase();
  if (
    s === "approved" ||
    s === "active" ||
    s === "present" ||
    s === "on time" ||
    s === "ontime" ||
    s === "completed" ||
    s === "linked"
  ) {
    return "green";
  }
  if (s === "pending" || s === "late" || s === "warning") {
    return "orange";
  }
  if (
    s === "rejected" ||
    s === "absent" ||
    s === "expired" ||
    s === "inactive" ||
    s === "earlyout" ||
    s === "early out" ||
    s === "early_out"
  ) {
    return "red";
  }
  if (s === "leave" || s === "overtime" || s === "outofoffice" || s === "meeting") {
    return "blue";
  }
  return "neutral";
}

const TONE_MAP: Record<BadgeTone, string> = {
  green: "bg-[#34c759]/15 text-[#1c8c38] dark:bg-[#30d158]/20 dark:text-[#6ee787]",
  orange: "bg-[#ff9f0a]/15 text-[#b86700] dark:bg-[#ff9f0a]/20 dark:text-[#ffb340]",
  red: "bg-[#ff3b30]/15 text-[#c62218] dark:bg-[#ff453a]/20 dark:text-[#ff6961]",
  blue: "bg-[var(--link)]/15 text-[#005ec4] dark:bg-[var(--brand-fill-dark)]/20 dark:text-[#5ac8fa]",
  navy: "bg-[var(--brand)]/12 text-[var(--brand)] dark:bg-white/15 dark:text-white",
  gold: "bg-[#C6A033]/18 text-[#8f6f12] dark:bg-[#d4af37]/20 dark:text-[#f5d061]",
  neutral: "bg-black/[0.06] text-[var(--text-secondary)] dark:bg-white/10",
};

export function StatusBadge({
  label,
  tone,
  className,
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const { t } = useI18n();
  const resolved = tone ?? inferStatusTone(label);
  // Known statuses show in the chosen language; any other label as given.
  const key = STATUS_KEYS[(label ?? "").trim().toLowerCase().replace(/[\s_-]/g, "")];
  const text = key ? t(key) : label;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap",
        TONE_MAP[resolved],
        className,
      )}
    >
      {text}
    </span>
  );
}
