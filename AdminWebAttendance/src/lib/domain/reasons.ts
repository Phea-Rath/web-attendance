import type {
  Attendance,
  AttendanceRequest,
  DailySchedule,
  ScheduleOverride,
  Shift,
  TimeSchedule,
} from "@/types/models";
import { parseScheduledDateTime, toYmd } from "@/lib/utils/time";
import { effectiveDayShifts } from "@/lib/domain/reports";

export type CheckTimingKind =
  | "late"
  | "earlyIn"
  | "earlyOut"
  | "overtime"
  | "onTime";

export interface CheckTimingVariance {
  kind: CheckTimingKind;
  minutes: number;
}

export interface ResolvedReasonEntry {
  kind: "in" | "out";
  text: string;
}

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/**
 * Resolves the TimeSchedule for an attendance record via direct `timeId`,
 * `shiftId`, or the employee's matching weekday schedule fallback.
 */
export function resolveAttendanceTimeSchedule(params: {
  attendance?: Attendance | null;
  timeMap: Record<string, TimeSchedule>;
  shiftMap: Record<string, Shift>;
  dailySchedules?: DailySchedule[];
  shiftsByDaily?: Record<string, Shift[]>;
  /** Approved shift swaps keyed `${employeeInCompanyId}_${YYYY-MM-DD}` (indexScheduleOverrides). */
  overridesByKey?: Record<string, ScheduleOverride>;
}): TimeSchedule | undefined {
  const { attendance, timeMap, shiftMap, dailySchedules, shiftsByDaily, overridesByKey } = params;
  if (!attendance) return undefined;

  if (attendance.timeId && timeMap[attendance.timeId]) {
    return timeMap[attendance.timeId];
  }

  if (attendance.shiftId && shiftMap[attendance.shiftId]?.timeId) {
    const tId = shiftMap[attendance.shiftId].timeId!;
    if (timeMap[tId]) return timeMap[tId];
  }

  const refDate = attendance.timeIn ?? attendance.timeOut ?? attendance.createdAt;
  if (refDate && attendance.employeeInCompanyId && dailySchedules && shiftsByDaily) {
    const dayName = WEEKDAYS[refDate.getDay()];
    const daily = dailySchedules.find(
      (d) =>
        d.employeeInCompanyId === attendance.employeeInCompanyId &&
        d.dayName?.toLowerCase() === dayName.toLowerCase(),
    );
    const baseShifts = daily ? shiftsByDaily[daily.id] ?? [] : [];
    // Apply approved swaps: a covering employee has no daily of their own that day.
    const dayShifts = effectiveDayShifts(
      baseShifts,
      overridesByKey?.[`${attendance.employeeInCompanyId}_${toYmd(refDate)}`],
      shiftMap,
    );
    const shiftWithTime = dayShifts.find((s) => s.timeId && timeMap[s.timeId]);
    if (shiftWithTime?.timeId) {
      return timeMap[shiftWithTime.timeId];
    }
  }

  return undefined;
}

/**
 * Computes check-in arrival variance (late / early / on-time in whole minutes).
 */
export function computeCheckInVariance(
  timeIn?: Date | null,
  scheduledStartStr?: string | null,
): CheckTimingVariance | null {
  if (!timeIn || !scheduledStartStr) return null;
  const scheduledStart = parseScheduledDateTime(scheduledStartStr, timeIn);
  if (!scheduledStart) return null;

  const diffMs = timeIn.getTime() - scheduledStart.getTime();
  if (diffMs > 0) {
    const minutes = Math.floor(diffMs / 60000);
    return minutes > 0 ? { kind: "late", minutes } : { kind: "onTime", minutes: 0 };
  }
  const minutes = Math.floor(-diffMs / 60000);
  return minutes > 0 ? { kind: "earlyIn", minutes } : { kind: "onTime", minutes: 0 };
}

/**
 * Computes check-out departure variance (early leave / overtime / on-time in whole minutes).
 */
export function computeCheckOutVariance(
  timeOut?: Date | null,
  scheduledEndStr?: string | null,
): CheckTimingVariance | null {
  if (!timeOut || !scheduledEndStr) return null;
  const scheduledEnd = parseScheduledDateTime(scheduledEndStr, timeOut);
  if (!scheduledEnd) return null;

  const diffMs = scheduledEnd.getTime() - timeOut.getTime();
  if (diffMs > 0) {
    const minutes = Math.floor(diffMs / 60000);
    return minutes > 0 ? { kind: "earlyOut", minutes } : { kind: "onTime", minutes: 0 };
  }
  const minutes = Math.floor(-diffMs / 60000);
  return minutes > 0 ? { kind: "overtime", minutes } : { kind: "onTime", minutes: 0 };
}

/**
 * Extracts employee-submitted check-in / check-out reason entries from the linked
 * Attendance record, prioritizing `request.checkType` when set.
 */
export function resolveAttendanceReasons(
  request: AttendanceRequest,
  attendance?: Attendance | null,
): ResolvedReasonEntry[] {
  const reasonIn = attendance?.reasonIn?.trim() ?? "";
  const reasonOut = attendance?.reasonOut?.trim() ?? "";
  const checkType = request.checkType?.trim().toLowerCase();

  if (checkType === "in") {
    if (reasonIn) return [{ kind: "in", text: reasonIn }];
    if (reasonOut) return [{ kind: "out", text: reasonOut }];
    return [];
  }

  if (checkType === "out") {
    if (reasonOut) return [{ kind: "out", text: reasonOut }];
    if (reasonIn) return [{ kind: "in", text: reasonIn }];
    return [];
  }

  const entries: ResolvedReasonEntry[] = [];
  if (reasonIn) entries.push({ kind: "in", text: reasonIn });
  if (reasonOut) entries.push({ kind: "out", text: reasonOut });
  return entries;
}
