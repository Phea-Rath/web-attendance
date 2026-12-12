import {
  type Attendance,
  type AttendanceRequest,
  type Branch,
  type DailySchedule,
  type Department,
  type Employee,
  type Holiday,
  type LeaveDetail,
  type Position,
  type Profile,
  type RequestItem,
  type ScheduleOverride,
  type Shift,
  type TimeRangeDetail,
  type TimeSchedule,
  holidayCoversDate,
  isHolidayType,
} from "@/types/models";
import {
  formatTimeDisplay,
  isSameDay,
  minutesBetweenTimes,
  parseScheduledDateTime,
  toYmd,
} from "@/lib/utils/time";

export const HQ_BRANCH_FILTER = "__hq__";

export interface ReportShiftCell {
  checkInText: string;
  checkOutText: string;
}

export interface ReportDailyLog {
  date: Date;
  dateYmd: string;
  dayName: string;
  empName?: string;
  staffId?: string;
  checkInTime: string;
  checkOutTime: string;
  statusIn: string;
  statusOut: string;
  statusLabel: "Present" | "Absent" | "Leave" | "OOO" | "Holiday" | "Swapped";
  branchName: string;
  branchIds?: Array<string | null>;
  earlyInMinutes: number;
  lateMinutes: number;
  earlyOutMinutes: number;
  workedHours: number;
  absentDayValue: number;
  leaveDayValue: number;
  otHoursValue: number;
  remark: string;
  shiftCells: ReportShiftCell[];
}

export interface ReportEmployeeSummary {
  employeeInCompanyId: string;
  userId: string;
  name: string;
  staffId: string;
  departmentName: string;
  positionName: string;
  branchName?: string;
  branchIds?: string[];
  startWorkDate?: Date | null;
  endWorkDate?: Date | null;
  workingDays: number;
  scheduledShiftsCount: number;
  presentDays: number;
  onTimeShiftCount: number;
  lateCount: number;
  lateMinutes: number;
  earlyTimes: number;
  earlyMinutes: number;
  earlyOutCount: number;
  earlyOutMinutes: number;
  absentCount: number;
  leaveCount: number;
  otHours: number;
  oooHours: number;
  totalWorkedHours: number;
  scheduledHours: number;
  compliancePct: number;
  ratingStar: number;
  maxDayShifts: number;
  dailyLogs: ReportDailyLog[];
}

export interface AbsentEmployeeRecord {
  employee: Employee;
  profile: Profile | null;
  departmentName: string;
  positionName: string;
  branchName?: string;
  branchIds?: Array<string | null>;
  scheduledSlots: TimeSchedule[];
  missingSlots?: TimeSchedule[];
  leaveSlots?: TimeSchedule[];
  status: "Absent" | "On Leave" | "Holiday";
  isPartial?: boolean;
  scheduledCount?: number;
  absentCount?: number;
  leaveCount?: number;
  date?: Date;
  dateYmd?: string;
  leaveReason?: string | null;
}

export interface DailyStatusPoint {
  date: Date;
  dateYmd: string;
  dateLabel: string;
  onTime: number;
  late: number;
  earlyOut: number;
  leave: number;
  absent: number;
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

export const REPORT_GRACE_MINUTES = 5;
export const REPORT_UNAPPROVED_LEAVE_THRESHOLD_MINUTES = 10;
export const REPORT_MIN_OT_MINUTES = 60;

export function formatCheckInOut(time?: Date | null, status?: string | null): string {
  if (!time) return "--:--";
  const formatted = formatTimeDisplay(time);
  return status ? `${formatted} (${status})` : formatted;
}

export function enumerateDates(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const limit = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cur <= limit && days.length < 370) {
    days.push(new Date(cur.getTime()));
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

export function isDateWithinEmploymentBounds(emp: Employee, date: Date): boolean {
  const dayKey = toYmd(date);
  if (emp.startWorkDate && dayKey < toYmd(emp.startWorkDate)) {
    return false;
  }
  if (emp.endWorkDate && dayKey > toYmd(emp.endWorkDate)) {
    return false;
  }
  return true;
}

function dateCoversRequest(req: RequestItem, date: Date): boolean {
  const startRef = req.startDate ?? req.createdAt;
  if (!startRef) return false;
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const s = new Date(
    startRef.getFullYear(),
    startRef.getMonth(),
    startRef.getDate(),
  );
  const e = req.endDate
    ? new Date(req.endDate.getFullYear(), req.endDate.getMonth(), req.endDate.getDate())
    : s;
  return d >= s && d <= e;
}

/** Shifts ordered by their start time on a day (unknown times last). */
export function sortShiftsByStart(
  list: Shift[],
  timeMap: Record<string, TimeSchedule>,
  day: Date,
): Shift[] {
  const startOf = (s: Shift) => {
    const t = s.timeId ? timeMap[s.timeId] : undefined;
    return t?.startTime ? parseScheduledDateTime(t.startTime, day)?.getTime() ?? null : null;
  };
  return [...list].sort((a, b) => {
    const sa = startOf(a);
    const sb = startOf(b);
    if (sa === null) return 1;
    if (sb === null) return -1;
    return sa - sb;
  });
}

/**
 * The day's working minutes for leave deductions: its working_hour, else
 * the real length of its shifts, else 8 hours.
 */
export function dayWorkingMinutes(
  workingHour: number,
  dayShifts: Shift[],
  timeMap: Record<string, TimeSchedule>,
  day: Date,
): number {
  if (workingHour > 0) return workingHour * 60;
  const shiftMinutes = dayShifts.reduce(
    (sum, sh) =>
      sum + resolveScheduledBounds(sh.timeId ? timeMap[sh.timeId] : undefined, day).scheduledMinutes,
    0,
  );
  return shiftMinutes > 0 ? shiftMinutes : 8 * 60;
}

function normalizeBranchId(id?: string | null): string | null {
  const trimmed = id?.trim();
  return trimmed ? trimmed : null;
}

function resolveShiftBranchId(
  sh: Shift,
  dailyBranchById: Record<string, string | null>,
): string | null {
  return (
    normalizeBranchId(sh.branchId) ??
    (sh.dailyId ? dailyBranchById[sh.dailyId] ?? null : null)
  );
}

function formatBranchLabels(
  ids: Array<string | null>,
  branchMap: Record<string, string>,
  hasCompanyBranches: boolean,
): string {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const id of ids) {
    const key = id ?? "__hq__";
    if (seen.has(key)) continue;
    seen.add(key);
    if (id) {
      labels.push(branchMap[id] ?? id);
    } else if (hasCompanyBranches) {
      labels.push("Main HQ");
    }
  }
  return labels.length > 0 ? labels.join(", ") : "--";
}

function buildBranchContext(params: {
  branches?: Branch[];
  branchMembersByBranch?: Record<string, string[]>;
  dailySchedules: DailySchedule[];
  shifts: Shift[];
  attendances: Attendance[];
  scheduleOverrides?: ScheduleOverride[];
  branchId?: string | null;
}) {
  const {
    branches = [],
    branchMembersByBranch,
    dailySchedules,
    shifts,
    attendances,
    scheduleOverrides = [],
    branchId,
  } = params;
  const activeFilter = branchId?.trim() || "";
  const branchMap = Object.fromEntries(branches.map((b) => [b.id, b.name]));
  const dailyBranchById: Record<string, string | null> = {};
  dailySchedules.forEach((d) => {
    dailyBranchById[d.id] = normalizeBranchId(d.branchId);
  });

  const membersByEmp: Record<string, Set<string>> = {};
  if (branchMembersByBranch) {
    Object.entries(branchMembersByBranch).forEach(([bId, eicIds]) => {
      eicIds.forEach((eid) => {
        if (!eid) return;
        (membersByEmp[eid] ??= new Set()).add(bId);
      });
    });
  }

  const dailyById = Object.fromEntries(dailySchedules.map((d) => [d.id, d]));
  const shiftById = Object.fromEntries(shifts.map((s) => [s.id, s]));
  const empExplicitBranches: Record<string, Set<string>> = {};
  const empHasUnassignedShift: Record<string, boolean> = {};

  shifts.forEach((sh) => {
    const d = sh.dailyId ? dailyById[sh.dailyId] : undefined;
    const eid = d?.employeeInCompanyId;
    if (!eid) return;
    const b = resolveShiftBranchId(sh, dailyBranchById);
    if (b) {
      (empExplicitBranches[eid] ??= new Set()).add(b);
    } else {
      empHasUnassignedShift[eid] = true;
    }
  });

  scheduleOverrides.forEach((ov) => {
    const eid = ov.employeeInCompanyId;
    if (!eid) return;
    ov.add.forEach((a) => {
      const sh = shiftById[a.shiftId];
      const b = normalizeBranchId(a.branchId) ?? (sh ? resolveShiftBranchId(sh, dailyBranchById) : null);
      if (b) {
        (empExplicitBranches[eid] ??= new Set()).add(b);
      }
    });
  });

  const empAttBranches: Record<string, Set<string | null>> = {};
  attendances.forEach((a) => {
    if (!a.employeeInCompanyId) return;
    (empAttBranches[a.employeeInCompanyId] ??= new Set()).add(
      normalizeBranchId(a.branchId),
    );
  });

  const isLegacySingleBranchOnly = (eid: string, targetBranch: string): boolean => {
    const mems = membersByEmp[eid];
    return Boolean(
      mems &&
        mems.size === 1 &&
        mems.has(targetBranch) &&
        (empExplicitBranches[eid]?.size ?? 0) === 0 &&
        !empAttBranches[eid]?.has(null),
    );
  };

  const isEligibleEmployee = (eid: string): boolean => {
    if (!activeFilter) return true;
    const mems = membersByEmp[eid];
    if (activeFilter === HQ_BRANCH_FILTER) {
      if (empAttBranches[eid]?.has(null)) return true;
      if (!mems || mems.size === 0) return true;
      if (mems.size === 1 && (empExplicitBranches[eid]?.size ?? 0) === 0) {
        return false;
      }
      return Boolean(empHasUnassignedShift[eid]);
    }
    return Boolean(
      mems?.has(activeFilter) ||
        empExplicitBranches[eid]?.has(activeFilter) ||
        empAttBranches[eid]?.has(activeFilter),
    );
  };

  const shiftMatches = (eid: string, sh: Shift): boolean => {
    if (!activeFilter) return true;
    const shB = resolveShiftBranchId(sh, dailyBranchById);
    if (activeFilter === HQ_BRANCH_FILTER) return !shB;
    if (shB === activeFilter) return true;
    if (!shB && isLegacySingleBranchOnly(eid, activeFilter)) return true;
    return false;
  };

  const attMatches = (att: Attendance): boolean => {
    if (!activeFilter) return true;
    const attB = normalizeBranchId(att.branchId);
    if (activeFilter === HQ_BRANCH_FILTER) return !attB;
    return attB === activeFilter;
  };

  return {
    activeFilter,
    hasCompanyBranches: branches.length > 0,
    branchMap,
    dailyBranchById,
    membersByEmp,
    isEligibleEmployee,
    shiftMatches,
    attMatches,
  };
}

/** The day's shifts a single scan covers (in before the shift ends, out after it starts). */
function coveredByScan(
  dayAtts: Attendance[],
  dayShifts: Shift[],
  timeMap: Record<string, TimeSchedule>,
  dailyBranchById: Record<string, string | null> = {},
): Shift[] {
  const att = dayAtts.length === 1 ? dayAtts[0] : undefined;
  if (!att?.timeIn || !att.timeOut) return [];
  const { timeIn, timeOut } = att;
  const attBranch = normalizeBranchId(att.branchId);
  return dayShifts.filter((sh) => {
    const shBranch = resolveShiftBranchId(sh, dailyBranchById);
    if (!attBranch && shBranch) return false;
    if (attBranch && shBranch && shBranch !== attBranch) return false;
    const { schedStart, schedEnd } = resolveScheduledBounds(
      sh.timeId ? timeMap[sh.timeId] : undefined,
      timeIn,
    );
    return Boolean(
      schedStart && schedEnd && schedStart < timeOut && schedEnd > timeIn,
    );
  });
}

/** Overrides keyed by `${employeeInCompanyId}_${YYYY-MM-DD}` (their doc id). */
export function indexScheduleOverrides(
  overrides: ScheduleOverride[] = [],
): Record<string, ScheduleOverride> {
  return Object.fromEntries(
    overrides.map((o) => [`${o.employeeInCompanyId}_${o.date}`, o]),
  );
}

/**
 * A day's shifts with approved shift swaps applied: the shifts the employee
 * gave away are removed, the ones they took over are added (base order,
 * then added). Same rule as applyOverride/addedOf in the Cloud Functions.
 */
export function effectiveDayShifts(
  base: Shift[],
  override: ScheduleOverride | undefined,
  shiftById: Record<string, Shift>,
): Shift[] {
  if (!override) return base;
  const removed = new Set(override.remove);
  const kept = base.filter((s) => !removed.has(s.id));
  const keptIds = new Set(kept.map((s) => s.id));
  const added = override.add
    .filter((a) => !keptIds.has(a.shiftId))
    .map(
      (a): Shift =>
        shiftById[a.shiftId] ?? {
          id: a.shiftId,
          timeId: a.timeId ?? null,
          branchId: a.branchId ?? null,
        },
    );
  return [...kept, ...added];
}

/** Whole minutes from a to b, truncated like Dart's Duration.inMinutes. */
function minutesBetween(a: Date, b: Date): number {
  return Math.trunc((b.getTime() - a.getTime()) / 60000);
}

function normalizeToken(raw?: string | null): string {
  return (raw ?? "").trim().toLowerCase().replace(/[\s_-]/g, "");
}

function resolveScheduledBounds(
  slot: TimeSchedule | undefined,
  refDay: Date,
): { schedStart: Date | null; schedEnd: Date | null; scheduledMinutes: number } {
  if (!slot?.startTime || !slot?.endTime) {
    return { schedStart: null, schedEnd: null, scheduledMinutes: 0 };
  }
  const schedStart = parseScheduledDateTime(slot.startTime, refDay);
  const rawEnd = parseScheduledDateTime(slot.endTime, refDay);
  if (!schedStart || !rawEnd) {
    return { schedStart: null, schedEnd: null, scheduledMinutes: 0 };
  }
  const schedEnd = new Date(rawEnd.getTime());
  if (schedEnd.getTime() < schedStart.getTime()) {
    schedEnd.setDate(schedEnd.getDate() + 1);
  }
  const scheduledMinutes = Math.max(
    0,
    Math.round((schedEnd.getTime() - schedStart.getTime()) / 60000),
  );
  return { schedStart, schedEnd, scheduledMinutes };
}

function getPassedScheduledMinutesToday(
  slot: TimeSchedule | undefined,
  now: Date,
): number {
  const { schedStart, schedEnd, scheduledMinutes } = resolveScheduledBounds(slot, now);
  if (!schedStart || !schedEnd || scheduledMinutes <= 0) return 0;
  if (now.getTime() <= schedStart.getTime()) return 0;
  if (now.getTime() >= schedEnd.getTime()) return scheduledMinutes;
  return Math.round((now.getTime() - schedStart.getTime()) / 60000);
}

interface FormattedAttendanceShift {
  checkInText: string;
  checkOutText: string;
  lateMin: number;
  earlyInMin: number;
  departEarlyMin: number;
  unapprovedLateMin: number;
  unapprovedDepartEarlyMin: number;
  otMin: number;
  workedMin: number;
  isOnTimeShift: boolean;
  remark: string;
}

function evaluateAttendanceShift(params: {
  att: Attendance;
  day: Date;
  slot?: TimeSchedule;
  approvedAttReqIn: Set<string>;
  approvedAttReqOut: Set<string>;
  approvedAttReqAny: Set<string>;
  now: Date;
}): FormattedAttendanceShift {
  const {
    att,
    day,
    slot,
    approvedAttReqIn,
    approvedAttReqOut,
    approvedAttReqAny,
    now,
  } = params;

  const isInApproved =
    approvedAttReqAny.has(att.id) ||
    approvedAttReqIn.has(att.id) ||
    att.isApproved ||
    att.isApprovedIn ||
    normalizeToken(att.statusIn) === "approved";

  const isOutApproved =
    approvedAttReqAny.has(att.id) ||
    approvedAttReqOut.has(att.id) ||
    att.isApproved ||
    att.isApprovedOut ||
    normalizeToken(att.statusOut) === "approved";

  const timeRefDay = att.timeIn ?? day;
  const { schedStart, schedEnd } = resolveScheduledBounds(slot, timeRefDay);

  let checkInText = att.timeIn ? formatTimeDisplay(att.timeIn) : "--";
  let checkOutText = att.timeOut ? formatTimeDisplay(att.timeOut) : "--";
  let lateMin = 0;
  let earlyInMin = 0;
  let departEarlyMin = 0;
  let otMin = 0;

  if (att.timeIn && schedStart) {
    if (att.timeIn.getTime() > schedStart.getTime()) {
      const diff = minutesBetween(schedStart, att.timeIn);
      // 5-minute grace period (< 5 min counts as on time)
      if (diff >= REPORT_GRACE_MINUTES) {
        lateMin = diff;
        checkInText += ` (Late ${lateMin}m)`;
      }
    } else if (att.timeIn.getTime() < schedStart.getTime()) {
      earlyInMin = minutesBetween(att.timeIn, schedStart);
      if (earlyInMin > 0) {
        checkInText += ` (Early ${earlyInMin}m)`;
      }
    }
  }

  if (att.timeOut && schedEnd) {
    if (att.timeOut.getTime() < schedEnd.getTime()) {
      const diff = minutesBetween(att.timeOut, schedEnd);
      if (diff >= REPORT_GRACE_MINUTES) {
        departEarlyMin = diff;
        checkOutText += ` (D/E ${departEarlyMin}m)`;
      }
    } else if (att.timeOut.getTime() > schedEnd.getTime()) {
      otMin = minutesBetween(schedEnd, att.timeOut);
    }
  }

  let workedMin = 0;
  if (att.timeIn) {
    if (att.timeOut && att.timeOut.getTime() > att.timeIn.getTime()) {
      workedMin = Math.round((att.timeOut.getTime() - att.timeIn.getTime()) / 60000);
    } else if (isSameDay(att.timeIn, now) && now.getTime() > att.timeIn.getTime()) {
      workedMin = Math.round((now.getTime() - att.timeIn.getTime()) / 60000);
    } else if (schedEnd && schedEnd.getTime() > att.timeIn.getTime()) {
      workedMin = Math.round((schedEnd.getTime() - att.timeIn.getTime()) / 60000);
    }
  }

  const remarks: string[] = [];
  if (att.reasonIn?.trim()) remarks.push(att.reasonIn.trim());
  if (att.reasonOut?.trim()) remarks.push(att.reasonOut.trim());
  if (remarks.length === 0 && lateMin > 0) {
    remarks.push(isInApproved ? "Late (Approved)" : "Late arrival");
  }
  if (remarks.length === 0 && departEarlyMin > 0) {
    remarks.push(isOutApproved ? "Early out (Approved)" : "Early departure");
  }

  const inToken = normalizeToken(att.statusIn);
  const isOnTimeShift =
    Boolean(att.timeIn) && lateMin === 0 && inToken !== "leave";

  return {
    checkInText,
    checkOutText,
    lateMin,
    earlyInMin,
    departEarlyMin,
    // Each late check-in / early check-out counts on its own, from 10 minutes.
    unapprovedLateMin:
      !isInApproved && lateMin >= REPORT_UNAPPROVED_LEAVE_THRESHOLD_MINUTES ? lateMin : 0,
    unapprovedDepartEarlyMin:
      !isOutApproved && departEarlyMin >= REPORT_UNAPPROVED_LEAVE_THRESHOLD_MINUTES
        ? departEarlyMin
        : 0,
    otMin,
    workedMin,
    isOnTimeShift,
    remark: remarks.join(" · "),
  };
}

export function calculateEmployeeSummaries(params: {
  startDate: Date;
  endDate: Date;
  employees: Employee[];
  profilesByUserId: Record<string, Profile>;
  attendances: Attendance[];
  requests: RequestItem[];
  leaveDetails?: LeaveDetail[];
  attendanceRequests?: AttendanceRequest[];
  timeRangeDetails: TimeRangeDetail[];
  dailySchedules: DailySchedule[];
  shifts: Shift[];
  timeSchedules: TimeSchedule[];
  holidays: Holiday[];
  branches: Branch[];
  departments: Department[];
  positions: Position[];
  /** Approved shift swaps (schedule_overrides) in the period. */
  scheduleOverrides?: ScheduleOverride[];
  /** Branch members keyed by branchId (ADR-001 / Policy A3). */
  branchMembersByBranch?: Record<string, string[]>;
  /** Optional branch filter: ""/null = All, HQ_BRANCH_FILTER = HQ, or branchId. */
  branchId?: string | null;
  now?: Date;
}): ReportEmployeeSummary[] {
  const {
    startDate,
    endDate,
    employees,
    profilesByUserId,
    attendances,
    requests,
    leaveDetails = [],
    attendanceRequests = [],
    timeRangeDetails,
    dailySchedules,
    shifts,
    timeSchedules,
    holidays,
    branches,
    departments,
    positions,
    scheduleOverrides = [],
    branchMembersByBranch,
    branchId,
    now = new Date(),
  } = params;

  const branchCtx = buildBranchContext({
    branches,
    branchMembersByBranch,
    dailySchedules,
    shifts,
    attendances,
    scheduleOverrides,
    branchId,
  });

  const overridesByKey = indexScheduleOverrides(scheduleOverrides);
  // Who took over an employee's shift on a day: `${coveredEic}_${ymd}` -> takers.
  const takersByCovered: Record<string, string[]> = {};
  scheduleOverrides.forEach((o) => {
    o.add.forEach((a) => {
      if (!a.forEmployeeInCompanyId || a.forEmployeeInCompanyId === o.employeeInCompanyId) return;
      const k = `${a.forEmployeeInCompanyId}_${o.date}`;
      const list = (takersByCovered[k] ??= []);
      if (!list.includes(o.employeeInCompanyId)) list.push(o.employeeInCompanyId);
    });
  });
  const shiftById = Object.fromEntries(shifts.map((s) => [s.id, s]));
  const nameByEic = Object.fromEntries(
    employees.map((e) => [
      e.id,
      (e.userId && profilesByUserId[e.userId]?.name) || e.staffId || "",
    ]),
  );

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const { branchMap, dailyBranchById } = branchCtx;
  const deptMap = Object.fromEntries(departments.map((d) => [d.id, d.name ?? ""]));
  const posMap = Object.fromEntries(positions.map((p) => [p.id, p.name ?? ""]));
  const timeMap = Object.fromEntries(timeSchedules.map((t) => [t.id, t]));

  const shiftsByDaily: Record<string, Shift[]> = {};
  shifts.forEach((s) => {
    if (!s.dailyId) return;
    (shiftsByDaily[s.dailyId] ??= []).push(s);
  });

  const leaveDetailsByReq: Record<string, LeaveDetail[]> = {};
  leaveDetails.forEach((ld) => {
    if (!ld.requestId) return;
    (leaveDetailsByReq[ld.requestId] ??= []).push(ld);
  });

  const timeRangesByReq: Record<string, TimeRangeDetail[]> = {};
  timeRangeDetails.forEach((tr) => {
    if (!tr.requestId) return;
    (timeRangesByReq[tr.requestId] ??= []).push(tr);
  });

  const approvedAttReqIn = new Set<string>();
  const approvedAttReqOut = new Set<string>();
  const approvedAttReqAny = new Set<string>();
  attendanceRequests.forEach((ar) => {
    if (normalizeToken(ar.status) !== "approved" || !ar.attendanceId) return;
    const ct = normalizeToken(ar.checkType);
    if (ct === "in") approvedAttReqIn.add(ar.attendanceId);
    else if (ct === "out") approvedAttReqOut.add(ar.attendanceId);
    else approvedAttReqAny.add(ar.attendanceId);
  });

  const allDays = enumerateDates(startDate, endDate);

  return employees
    .filter((e) => !e.isDeleted && branchCtx.isEligibleEmployee(e.id))
    .map((emp) => {
      const profile = emp.userId ? profilesByUserId[emp.userId] : undefined;
      const empAtts = attendances.filter(
        (a) => a.employeeInCompanyId === emp.id && branchCtx.attMatches(a),
      );
      const empReqs = requests.filter(
        (r) =>
          r.employeeInCompanyId === emp.id &&
          normalizeToken(r.status) === "approved",
      );
      const empDailies = dailySchedules.filter(
        (d) => d.employeeInCompanyId === emp.id,
      );
      const observedBranchIds = new Set<string | null>();
      branchCtx.membersByEmp[emp.id]?.forEach((b) => observedBranchIds.add(b));
      empAtts.forEach((a) => observedBranchIds.add(normalizeBranchId(a.branchId)));

      let workingDays = 0;
      let scheduledShiftsCount = 0;
      let presentDays = 0;
      let onTimeShiftCount = 0;
      let lateCount = 0;
      let lateMinutes = 0;
      let earlyTimes = 0;
      let earlyMinutes = 0;
      let earlyOutCount = 0;
      let earlyOutMinutes = 0;
      let absentCount = 0;
      let leaveDaysTotal = 0;
      let totalOtHours = 0;
      let oooMinutes = 0;
      let totalWorkedMinutes = 0;
      let totalScheduledMinutes = 0;
      let maxDayShifts = 1;
      const dailyLogs: ReportDailyLog[] = [];

      for (const day of allDays) {
        if (!isDateWithinEmploymentBounds(emp, day)) continue;

        const dayYmd = toYmd(day);
        const dayName = WEEKDAYS[day.getDay()];
        const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0);
        const isFuture = dayStart.getTime() > todayStart.getTime();
        const isToday = isSameDay(dayStart, todayStart);

        const matchedHoliday = holidays.find(
          (h) => isHolidayType(h) && holidayCoversDate(h, day),
        );
        const dayHoliday = Boolean(matchedHoliday);

        const matchingDailies = empDailies.filter(
          (d) => d.dayName?.toLowerCase() === dayName.toLowerCase(),
        );
        const baseShifts = matchingDailies.flatMap((d) => shiftsByDaily[d.id] ?? []);
        const override = overridesByKey[`${emp.id}_${dayYmd}`];
        // In start-time order, as the admin app does: shift 1 is the earliest.
        const dayShifts = sortShiftsByStart(
          effectiveDayShifts(
            baseShifts,
            override,
            shiftById,
          ).filter((sh) => branchCtx.shiftMatches(emp.id, sh)),
          timeMap,
          day,
        );
        dayShifts.forEach((sh) => {
          const sb = resolveShiftBranchId(sh, dailyBranchById);
          if (sb) observedBranchIds.add(sb);
        });
        // A day whose shifts were all given away (or filtered out) has no working hours left.
        const totalMatchingHours = matchingDailies.reduce(
          (acc, d) => acc + (d.workingHour ?? 0),
          0,
        );
        const dayWorkingHour =
          dayShifts.length > 0 || (!override && !branchCtx.activeFilter)
            ? totalMatchingHours
            : 0;
        const coveringNotes = (override?.add ?? [])
          .map((a) => a.forEmployeeInCompanyId && nameByEic[a.forEmployeeInCompanyId])
          .filter(Boolean)
          .map((name) => `Covering ${name}`);
        // Shifts this employee handed to someone else (swap / cover / change).
        const gaveAway = baseShifts.some((s) => override?.remove.includes(s.id));
        const takerNames = (takersByCovered[`${emp.id}_${dayYmd}`] ?? [])
          .map((id) => nameByEic[id])
          .filter(Boolean);
        const swapNotes = gaveAway
          ? [takerNames.length > 0 ? `Shift handed to ${takerNames.join(", ")}` : "Shift handed over"]
          : [];
        const swapRemarks = [...swapNotes, ...coveringNotes];
        // Shifts taken over as a one-way cover (not a two-way swap): a completed
        // one counts as overtime for the employee who covered.
        const coverShiftIds = new Set(
          (override?.add ?? [])
            .filter(
              (a) =>
                a.forEmployeeInCompanyId &&
                a.forEmployeeInCompanyId !== emp.id &&
                !overridesByKey[`${a.forEmployeeInCompanyId}_${dayYmd}`]?.add.some(
                  (x) => x.forEmployeeInCompanyId === emp.id,
                ),
            )
            .map((a) => a.shiftId),
        );
        let coverOtMin = 0;
        const hasSchedule = dayShifts.length > 0 || dayWorkingHour > 0;
        if (dayShifts.length > maxDayShifts) {
          maxDayShifts = dayShifts.length;
        }

        const dayAtts = empAtts.filter((a) => isSameDay(a.timeIn ?? a.createdAt, day));

        if (!isFuture && ((hasSchedule && !dayHoliday) || dayAtts.length > 0)) {
          workingDays++;
        }

        if (!isFuture && !dayHoliday && dayShifts.length > 0) {
          scheduledShiftsCount += dayShifts.length;
          for (const sh of dayShifts) {
            const slot = sh.timeId ? timeMap[sh.timeId] : undefined;
            if (isToday) {
              totalScheduledMinutes += getPassedScheduledMinutesToday(slot, now);
            } else {
              totalScheduledMinutes += resolveScheduledBounds(slot, day).scheduledMinutes;
            }
          }
        } else if (!isFuture && !dayHoliday && dayWorkingHour > 0) {
          totalScheduledMinutes += Math.round(dayWorkingHour * 60);
        }

        const dayReqs = empReqs.filter((r) => dateCoversRequest(r, day));
        const leaveReqs = dayReqs.filter((r) => {
          const tk = normalizeToken(r.type);
          return tk.includes("leave") || tk === "annual";
        });
        const otReqs = dayReqs.filter((r) => {
          const tk = normalizeToken(r.type);
          return tk === "overtime" || tk === "ot";
        });
        const oooReqs = dayReqs.filter((r) => {
          const tk = normalizeToken(r.type);
          return tk === "outofoffice" || tk === "ooo";
        });
        const hasOutOfOffice = oooReqs.length > 0;

        // 1. Leave fraction from approved leave requests & shiftIds
        let dayLeaveCount = 0;
        const leaveNotes: string[] = [];
        for (const lr of leaveReqs) {
          if (lr.employeeReason?.trim()) leaveNotes.push(lr.employeeReason.trim());
          const allDetails = leaveDetailsByReq[lr.id] ?? [];
          const matchedDetails = allDetails.filter(
            (ld) => !ld.dayName?.trim() || ld.dayName.trim().toLowerCase() === dayName.toLowerCase(),
          );
          const dayDetails = matchedDetails.length > 0 ? matchedDetails : allDetails;
          if (dayDetails.length > 0) {
            for (const ld of dayDetails) {
              const sIds = ld.shiftIds ?? [];
              if (sIds.length > 0 && dayShifts.length > 0) {
                for (const sId of sIds) {
                  let matchIdx = dayShifts.findIndex((s) => s.id === sId || s.timeId === sId);
                  if (matchIdx === -1 && !shiftById[sId]) {
                    const lower = sId.toLowerCase();
                    if (lower.includes("morning") || lower.includes("am")) matchIdx = 0;
                    else if (lower.includes("afternoon") || lower.includes("pm"))
                      matchIdx = dayShifts.length > 1 ? 1 : 0;
                    else if (lower.includes("evening") || lower.includes("night"))
                      matchIdx = dayShifts.length > 2 ? 2 : dayShifts.length - 1;
                  }
                  if (matchIdx >= 0) {
                    dayLeaveCount += 1 / dayShifts.length;
                  }
                }
              } else if (sIds.length === 1) {
                dayLeaveCount += 0.5;
              } else {
                dayLeaveCount = 1;
              }
            }
          } else {
            dayLeaveCount = 1;
          }
        }
        dayLeaveCount = Math.min(1, dayLeaveCount);

        // 2. OT & OOO requested durations (with overnight support via minutesBetweenTimes)
        let dayOtMin = 0;
        const otNotes: string[] = [];
        for (const ot of otReqs) {
          if (ot.employeeReason?.trim()) otNotes.push(ot.employeeReason.trim());
          const allRanges = timeRangesByReq[ot.id] ?? [];
          const dayMatched = allRanges.filter(
            (tr) => !tr.dayName?.trim() || tr.dayName.trim().toLowerCase() === dayName.toLowerCase(),
          );
          const ranges = dayMatched.length > 0 ? dayMatched : allRanges;
          for (const tr of ranges) {
            dayOtMin += minutesBetweenTimes(tr.startTime, tr.endTime, day);
          }
        }
        for (const ooo of oooReqs) {
          const ranges = (timeRangesByReq[ooo.id] ?? []).filter(
            (tr) => !tr.dayName || tr.dayName.toLowerCase() === dayName.toLowerCase(),
          );
          for (const tr of ranges) {
            oooMinutes += minutesBetweenTimes(tr.startTime, tr.endTime, day);
          }
        }

        // 3. Pair day attendances cleanly to shifts (handles spanning + multi-shift)
        let dayLateMin = 0;
        let dayEarlyMin = 0;
        let dayDepartEarlyMin = 0;
        let dayUnapprovedLateMin = 0;
        let dayUnapprovedDepartEarlyMin = 0;
        let dayWorkedMin = 0;
        let dayAbsentValue = 0;
        const shiftCells: ReportShiftCell[] = [];
        const dayRemarks: string[] = [];

        if (dayAtts.length > 0) {
          presentDays++;
          const slotToAtt = new Map<number, Attendance>();
          const unassigned = [...dayAtts];

          if (dayShifts.length > 0) {
            // Pass 1: exact shiftId
            dayShifts.forEach((sh, idx) => {
              const foundIdx = unassigned.findIndex(
                (a) => Boolean(a.shiftId && a.shiftId === sh.id),
              );
              if (foundIdx >= 0) {
                slotToAtt.set(idx, unassigned[foundIdx]);
                unassigned.splice(foundIdx, 1);
              }
            });

            // Pass 2: timeId + exact branch match (prevents cross-branch collision on shared time_id)
            dayShifts.forEach((sh, idx) => {
              if (slotToAtt.has(idx)) return;
              const shBranch = resolveShiftBranchId(sh, dailyBranchById);
              const foundIdx = unassigned.findIndex(
                (a) =>
                  Boolean(a.timeId && a.timeId === sh.timeId) &&
                  normalizeBranchId(a.branchId) === shBranch,
              );
              if (foundIdx >= 0) {
                slotToAtt.set(idx, unassigned[foundIdx]);
                unassigned.splice(foundIdx, 1);
              }
            });

            // Pass 3: legacy timeId fallback on unassigned shift when no other shift owns att.branchId
            dayShifts.forEach((sh, idx) => {
              if (slotToAtt.has(idx)) return;
              const shBranch = resolveShiftBranchId(sh, dailyBranchById);
              if (shBranch !== null) return;
              const foundIdx = unassigned.findIndex(
                (a) => Boolean(a.timeId && a.timeId === sh.timeId),
              );
              if (foundIdx >= 0) {
                slotToAtt.set(idx, unassigned[foundIdx]);
                unassigned.splice(foundIdx, 1);
              }
            });

            for (const att of [...unassigned]) {
              if (!att.timeIn) continue;
              const attBranch = normalizeBranchId(att.branchId);
              let bestIdx = -1;
              let minDiff = Number.POSITIVE_INFINITY;
              dayShifts.forEach((sh, idx) => {
                if (slotToAtt.has(idx)) return;
                const shBranch = resolveShiftBranchId(sh, dailyBranchById);
                if (shBranch && attBranch && shBranch !== attBranch) return;
                if (shBranch && !attBranch) return;
                const ts = sh.timeId ? timeMap[sh.timeId] : undefined;
                const sTime = ts?.startTime ? parseScheduledDateTime(ts.startTime, att.timeIn!) : null;
                if (sTime) {
                  const diff = Math.abs(att.timeIn!.getTime() - sTime.getTime());
                  if (diff < minDiff) {
                    minDiff = diff;
                    bestIdx = idx;
                  }
                }
              });
              if (bestIdx >= 0) {
                slotToAtt.set(bestIdx, att);
                unassigned.splice(unassigned.indexOf(att), 1);
              }
            }
          }

          for (const att of unassigned) {
            for (let sIdx = 0; sIdx < Math.max(dayShifts.length, dayAtts.length); sIdx++) {
              if (!slotToAtt.has(sIdx)) {
                slotToAtt.set(sIdx, att);
                break;
              }
            }
          }

          // One scan whose time in/out covers two or more of the day's shifts
          // (e.g. 8-12 and 1-5, in 8:00 out 4:30 PM). A shift that starts after
          // the scan out (an evening shift not worked) is not covered.
          const coveredShifts = coveredByScan(dayAtts, dayShifts, timeMap, dailyBranchById);
          const isSpanning = coveredShifts.length >= 2;

          if (isSpanning) {
            const att = dayAtts[0];
            // In against the first covered shift's start, out against the last
            // covered shift's end.
            const first = timeMap[coveredShifts[0].timeId ?? ""];
            const last = timeMap[coveredShifts[coveredShifts.length - 1].timeId ?? ""];
            const spanningSlot: TimeSchedule = {
              id: "spanning",
              startTime: first?.startTime,
              endTime: last?.endTime,
            };

            const evalRes = evaluateAttendanceShift({
              att,
              day,
              slot: spanningSlot,
              approvedAttReqIn,
              approvedAttReqOut,
              approvedAttReqAny,
              now,
            });
            dayLateMin += evalRes.lateMin;
            dayEarlyMin += evalRes.earlyInMin;
            dayDepartEarlyMin += evalRes.departEarlyMin;
            dayUnapprovedLateMin += evalRes.unapprovedLateMin;
            dayUnapprovedDepartEarlyMin += evalRes.unapprovedDepartEarlyMin;
            dayWorkedMin += evalRes.workedMin;
            if (att.timeIn && att.timeOut) {
              for (const cs of coveredShifts) {
                if (!coverShiftIds.has(cs.id)) continue;
                coverOtMin += resolveScheduledBounds(
                  cs.timeId ? timeMap[cs.timeId] : undefined,
                  day,
                ).scheduledMinutes;
              }
            }
            // On time covers every shift of the day; late still covers the
            // later shifts, since the employee was already at work.
            if (evalRes.isOnTimeShift) onTimeShiftCount += coveredShifts.length;
            else onTimeShiftCount += coveredShifts.length - 1;
            if (evalRes.remark) dayRemarks.push(evalRes.remark);
            shiftCells.push({
              checkInText: evalRes.checkInText,
              checkOutText: evalRes.checkOutText,
            });
          } else {
            const totalSlots = Math.max(dayShifts.length, slotToAtt.size, 1);
            for (let sIdx = 0; sIdx < totalSlots; sIdx++) {
              const att = slotToAtt.get(sIdx);
              if (!att) {
                shiftCells.push({ checkInText: "--", checkOutText: "--" });
                continue;
              }
              const sh = dayShifts[sIdx];
              const slot =
                (sh?.timeId && timeMap[sh.timeId]) ||
                (att.timeId && timeMap[att.timeId]) ||
                undefined;
              const evalRes = evaluateAttendanceShift({
                att,
                day,
                slot,
                approvedAttReqIn,
                approvedAttReqOut,
                approvedAttReqAny,
                now,
              });
              dayLateMin += evalRes.lateMin;
              dayEarlyMin += evalRes.earlyInMin;
              dayDepartEarlyMin += evalRes.departEarlyMin;
              dayUnapprovedLateMin += evalRes.unapprovedLateMin;
              dayUnapprovedDepartEarlyMin += evalRes.unapprovedDepartEarlyMin;
              dayWorkedMin += evalRes.workedMin;
              if (sh && coverShiftIds.has(sh.id) && att.timeIn && att.timeOut) {
                coverOtMin += Math.min(
                  evalRes.workedMin,
                  resolveScheduledBounds(slot, day).scheduledMinutes,
                );
              }
              if (evalRes.isOnTimeShift) onTimeShiftCount += 1;
              if (evalRes.remark) dayRemarks.push(evalRes.remark);
              if (normalizeToken(att.statusIn) === "leave" && !hasOutOfOffice && dayLeaveCount === 0) {
                dayLeaveCount = 1;
              }
              shiftCells.push({
                checkInText: evalRes.checkInText,
                checkOutText: evalRes.checkOutText,
              });
            }
          }

          if (dayLateMin > 0) {
            lateCount++;
            lateMinutes += dayLateMin;
          }
          if (dayEarlyMin > 0) {
            earlyTimes++;
            earlyMinutes += dayEarlyMin;
          }
          if (dayDepartEarlyMin > 0) {
            earlyOutCount++;
            earlyOutMinutes += dayDepartEarlyMin;
          }
        } else if (!isFuture && hasSchedule && dayLeaveCount === 0 && !hasOutOfOffice && !dayHoliday) {
          dayAbsentValue = 1;
          absentCount += 1;
        }

        // Unapproved late / D/E (each >= 10 minutes) immediately deducts a fraction
        // of a day: minutes / the day's working minutes (not waiting for end of day).
        if (!hasOutOfOffice) {
          const totalUnapprovedMin = dayUnapprovedLateMin + dayUnapprovedDepartEarlyMin;
          if (totalUnapprovedMin > 0 && !dayHoliday) {
            dayLeaveCount +=
              totalUnapprovedMin / dayWorkingMinutes(dayWorkingHour, dayShifts, timeMap, day);
          }
        } else if (leaveReqs.length === 0) {
          dayLeaveCount = 0;
        }
        // Approved leave plus deductions never exceeds one day.
        dayLeaveCount = Math.min(1, dayLeaveCount);

        if (dayLeaveCount > 0) {
          leaveDaysTotal += dayLeaveCount;
        }

        if (coverOtMin > 0) {
          dayOtMin += coverOtMin;
          dayRemarks.push("Cover shift counted as OT");
        }
        const dayOtHours =
          dayOtMin >= REPORT_MIN_OT_MINUTES ? Math.floor(dayOtMin / 60) : 0;
        totalOtHours += dayOtHours;
        totalWorkedMinutes += dayWorkedMin;

        dayShifts.forEach((sh) => {
          observedBranchIds.add(resolveShiftBranchId(sh, dailyBranchById));
        });
        // Build chronological log entry when anything notable happened on this day
        const primaryAtt = dayAtts[0];
        if (dayAtts.length > 0) {
          const attBranchIds = dayAtts.map((a) => normalizeBranchId(a.branchId));
          const branchName = formatBranchLabels(
            attBranchIds,
            branchMap,
            branchCtx.hasCompanyBranches,
          );
          dailyLogs.push({
            date: day,
            dateYmd: dayYmd,
            dayName,
            empName: profile?.name ?? emp.staffId ?? "Employee",
            staffId: emp.staffId ?? "",
            checkInTime: formatTimeDisplay(primaryAtt?.timeIn),
            checkOutTime: formatTimeDisplay(primaryAtt?.timeOut),
            statusIn:
              dayLateMin > 0
                ? "Late"
                : normalizeToken(primaryAtt?.statusIn) === "leave"
                  ? "Leave"
                  : "On Time",
            statusOut:
              dayDepartEarlyMin > 0
                ? "Early Out"
                : primaryAtt?.timeOut
                  ? "On Time"
                  : "--",
            statusLabel: "Present",
            branchName,
            branchIds: Array.from(new Set(attBranchIds)),
            earlyInMinutes: dayEarlyMin,
            lateMinutes: dayLateMin,
            earlyOutMinutes: dayDepartEarlyMin,
            workedHours: Math.round((dayWorkedMin / 60) * 100) / 100,
            absentDayValue: 0,
            leaveDayValue: Math.round(dayLeaveCount * 1000) / 1000,
            otHoursValue: dayOtHours,
            remark:
              [...swapRemarks, ...dayRemarks, ...leaveNotes, ...otNotes, dayHoliday ? `Holiday: ${matchedHoliday?.holidayName ?? ""}` : ""]
                .filter(Boolean)
                .join(" · "),
            shiftCells,
          });
        } else if (
          (!isFuture && (dayAbsentValue > 0 || dayHoliday)) ||
          dayLeaveCount > 0 ||
          dayOtHours > 0 ||
          hasOutOfOffice
        ) {
          const statusLabel: ReportDailyLog["statusLabel"] = dayHoliday
            ? "Holiday"
            : hasOutOfOffice
              ? "OOO"
              : dayLeaveCount > 0
                ? "Leave"
                : dayOtHours > 0
                  ? "Present"
                  : "Absent";
          const cellLabel = dayOtHours > 0 && statusLabel === "Present" ? "Overtime" : statusLabel;
          const shiftBranchIds = dayShifts.map((sh) =>
            resolveShiftBranchId(sh, dailyBranchById),
          );
          dailyLogs.push({
            date: day,
            dateYmd: dayYmd,
            dayName,
            empName: profile?.name ?? emp.staffId ?? "Employee",
            staffId: emp.staffId ?? "",
            checkInTime: cellLabel,
            checkOutTime: "--",
            statusIn: cellLabel,
            statusOut: "--",
            statusLabel,
            branchName: formatBranchLabels(
              shiftBranchIds,
              branchMap,
              branchCtx.hasCompanyBranches,
            ),
            branchIds: Array.from(new Set(shiftBranchIds)),
            earlyInMinutes: 0,
            lateMinutes: 0,
            earlyOutMinutes: 0,
            workedHours: 0,
            absentDayValue: dayAbsentValue,
            leaveDayValue: Math.round(dayLeaveCount * 1000) / 1000,
            otHoursValue: dayOtHours,
            remark:
              [
                ...swapRemarks,
                dayHoliday
                  ? matchedHoliday?.holidayName ?? "Holiday"
                  : hasOutOfOffice
                    ? oooReqs[0]?.employeeReason ?? "Out of Office"
                    : dayLeaveCount > 0
                      ? leaveNotes.join(" · ") || "Approved Leave"
                      : dayOtHours > 0
                        ? otNotes.join(" · ") || "Approved Overtime"
                        : "Absent",
              ]
                .filter(Boolean)
                .join(" · "),
            shiftCells: [{ checkInText: cellLabel, checkOutText: "--" }],
          });
        } else if (!isFuture && !dayHoliday && gaveAway) {
          // Every shift of the day was handed over: no absence, but keep a trace.
          dailyLogs.push({
            date: day,
            dateYmd: dayYmd,
            dayName,
            empName: profile?.name ?? emp.staffId ?? "Employee",
            staffId: emp.staffId ?? "",
            checkInTime: "Swapped",
            checkOutTime: "--",
            statusIn: "Swapped",
            statusOut: "--",
            statusLabel: "Swapped",
            branchName: formatBranchLabels(
              baseShifts.map((sh) => resolveShiftBranchId(sh, dailyBranchById)),
              branchMap,
              branchCtx.hasCompanyBranches,
            ),
            branchIds: Array.from(
              new Set(baseShifts.map((sh) => resolveShiftBranchId(sh, dailyBranchById))),
            ),
            earlyInMinutes: 0,
            lateMinutes: 0,
            earlyOutMinutes: 0,
            workedHours: 0,
            absentDayValue: 0,
            leaveDayValue: 0,
            otHoursValue: 0,
            remark: swapRemarks.join(" · "),
            shiftCells: [{ checkInText: "Swapped", checkOutText: "--" }],
          });
        }
      }

      // RatingCalculator ratio: (totalWorkedMinutes / totalScheduledMinutes) * 5
      const rawRating =
        totalScheduledMinutes > 0
          ? (totalWorkedMinutes / totalScheduledMinutes) * 5
          : 5;
      const ratingStar = Math.max(0, Math.min(5, Math.round(rawRating * 10) / 10));
      const compliancePct =
        totalScheduledMinutes > 0
          ? Math.max(0, Math.min(100, Math.round((totalWorkedMinutes / totalScheduledMinutes) * 100)))
          : 100;

      const resolvedBranchIds = branchCtx.activeFilter
        ? branchCtx.activeFilter === HQ_BRANCH_FILTER
          ? []
          : [branchCtx.activeFilter]
        : (Array.from(observedBranchIds).filter(Boolean) as string[]);
      const summaryBranchIds: Array<string | null> = branchCtx.activeFilter
        ? [branchCtx.activeFilter === HQ_BRANCH_FILTER ? null : branchCtx.activeFilter]
        : Array.from(observedBranchIds);
      return {
        employeeInCompanyId: emp.id,
        userId: emp.userId ?? "",
        name: profile?.name ?? emp.staffId ?? "Employee",
        staffId: emp.staffId ?? "",
        departmentName:
          (emp.departmentId && deptMap[emp.departmentId]) || "--",
        positionName: (emp.positionId && posMap[emp.positionId]) || "--",
        branchIds: resolvedBranchIds,
        branchName: formatBranchLabels(
          summaryBranchIds,
          branchMap,
          branchCtx.hasCompanyBranches,
        ),
        startWorkDate: emp.startWorkDate ?? null,
        endWorkDate: emp.endWorkDate ?? null,
        workingDays,
        scheduledShiftsCount,
        presentDays,
        onTimeShiftCount,
        lateCount,
        lateMinutes,
        earlyTimes,
        earlyMinutes,
        earlyOutCount,
        earlyOutMinutes,
        absentCount,
        leaveCount: Math.round(leaveDaysTotal * 1000) / 1000,
        otHours: Math.round(totalOtHours * 100) / 100,
        oooHours: Math.round((oooMinutes / 60) * 100) / 100,
        totalWorkedHours: Math.round((totalWorkedMinutes / 60) * 100) / 100,
        scheduledHours: Math.round((totalScheduledMinutes / 60) * 100) / 100,
        compliancePct,
        ratingStar,
        maxDayShifts,
        dailyLogs,
      };
    });
}

export function buildDailyStatusTrend(params: {
  startDate: Date;
  endDate: Date;
  summaries: ReportEmployeeSummary[];
}): DailyStatusPoint[] {
  const { startDate, endDate, summaries } = params;
  const byYmd = new Map<string, DailyStatusPoint>();
  for (const day of enumerateDates(startDate, endDate)) {
    const ymd = toYmd(day);
    byYmd.set(ymd, {
      date: day,
      dateYmd: ymd,
      dateLabel: `${String(day.getMonth() + 1).padStart(2, "0")}/${String(day.getDate()).padStart(2, "0")}`,
      onTime: 0,
      late: 0,
      earlyOut: 0,
      leave: 0,
      absent: 0,
    });
  }

  for (const emp of summaries) {
    for (const log of emp.dailyLogs) {
      const point = byYmd.get(log.dateYmd);
      if (!point) continue;
      if (log.statusLabel === "Absent") point.absent += 1;
      else if (log.statusLabel === "Leave") point.leave += 1;
      else if (log.statusLabel === "Present") {
        if (log.lateMinutes > 0) point.late += 1;
        else point.onTime += 1;
        if (log.earlyOutMinutes > 0) point.earlyOut += 1;
      }
    }
  }

  return Array.from(byYmd.values());
}

export function calculateAbsentRecords(params: {
  date: Date;
  employees: Array<{ employee: Employee; profile: Profile | null }>;
  attendances: Attendance[];
  requests: RequestItem[];
  leaveDetails?: LeaveDetail[];
  dailySchedules: DailySchedule[];
  shifts: Shift[];
  timeSchedules: TimeSchedule[];
  holidays: Holiday[];
  branches?: Branch[];
  branchMembersByBranch?: Record<string, string[]>;
  branchId?: string | null;
  departments: Department[];
  positions: Position[];
  /** Approved shift swaps (schedule_overrides) of the day or period. */
  scheduleOverrides?: ScheduleOverride[];
  excludeHolidays?: boolean;
}): AbsentEmployeeRecord[] {
  const {
    date,
    employees,
    attendances,
    requests,
    leaveDetails = [],
    dailySchedules,
    shifts,
    timeSchedules,
    holidays,
    branches = [],
    branchMembersByBranch,
    branchId,
    departments,
    positions,
    scheduleOverrides = [],
    excludeHolidays = false,
  } = params;
  const branchCtx = buildBranchContext({
    branches,
    branchMembersByBranch,
    dailySchedules,
    shifts,
    attendances,
    scheduleOverrides,
    branchId,
  });
  const overridesByKey = indexScheduleOverrides(scheduleOverrides);
  const shiftById = Object.fromEntries(shifts.map((s) => [s.id, s]));

  const dayName = WEEKDAYS[date.getDay()].toLowerCase();
  const isHoliday = holidays.some(
    (h) => isHolidayType(h) && holidayCoversDate(h, date),
  );
  if (isHoliday && excludeHolidays) return [];

  const deptMap = Object.fromEntries(departments.map((d) => [d.id, d.name ?? ""]));
  const posMap = Object.fromEntries(positions.map((p) => [p.id, p.name ?? ""]));
  const timeMap = Object.fromEntries(timeSchedules.map((t) => [t.id, t]));
  const leaveDetailsByReq: Record<string, LeaveDetail[]> = {};
  leaveDetails.forEach((ld) => {
    if (!ld.requestId) return;
    (leaveDetailsByReq[ld.requestId] ??= []).push(ld);
  });

  const dateYmd = toYmd(date);
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  const dayAttendancesByEmp: Record<string, Attendance[]> = {};
  attendances
    .filter((a) => isSameDay(a.timeIn ?? a.createdAt, date) && branchCtx.attMatches(a))
    .forEach((a) => {
      if (!a.employeeInCompanyId) return;
      (dayAttendancesByEmp[a.employeeInCompanyId] ??= []).push(a);
    });

  const records: AbsentEmployeeRecord[] = [];
  for (const item of employees) {
    const emp = item.employee;
    if (!emp.isActive || emp.isDeleted) continue;
    if (!branchCtx.isEligibleEmployee(emp.id)) continue;
    if (!isDateWithinEmploymentBounds(emp, dayStart)) continue;

    const matchingDailies = dailySchedules.filter(
      (d) =>
        d.employeeInCompanyId === emp.id &&
        d.dayName?.toLowerCase() === dayName,
    );
    const matchingDailyIds = new Set(matchingDailies.map((d) => d.id));
    const empShifts = effectiveDayShifts(
      shifts.filter((s) => s.dailyId && matchingDailyIds.has(s.dailyId)),
      overridesByKey[`${emp.id}_${dateYmd}`],
      shiftById,
    ).filter((s) => branchCtx.shiftMatches(emp.id, s));
    if (empShifts.length === 0) continue;

    const empDayAtts = dayAttendancesByEmp[emp.id] ?? [];
    const hasUnboundAtt = empDayAtts.some((a) => !a.shiftId && !a.timeId);

    const approvedReqsToday = requests.filter(
      (r) =>
        r.employeeInCompanyId === emp.id &&
        r.status.toLowerCase() === "approved" &&
        dateCoversRequest(r, date),
    );

    const hasOoo = approvedReqsToday.some((r) => {
      const token = normalizeToken(r.type);
      return token === "outofoffice" || token === "ooo";
    });
    if (hasOoo) continue;

    const leaveReqs = approvedReqsToday.filter((r) => {
      const token = normalizeToken(r.type);
      return token.includes("leave") || token === "annual";
    });
    const leaveReq = leaveReqs[0];

    const leaveShiftIds = new Set<string>();
    let coversAllShiftsByLeave = false;
    for (const lr of leaveReqs) {
      const details = (leaveDetailsByReq[lr.id] ?? []).filter(
        (ld) => !ld.dayName || ld.dayName.toLowerCase() === dayName,
      );
      const explicitShiftIds = details.flatMap((ld) => ld.shiftIds ?? []);
      if (explicitShiftIds.length > 0) {
        explicitShiftIds.forEach((sid) => leaveShiftIds.add(sid));
      } else {
        coversAllShiftsByLeave = true;
      }
    }

    const scheduledSlots: TimeSchedule[] = [];
    const missingSlots: TimeSchedule[] = [];
    const leaveSlots: TimeSchedule[] = [];
    const unresolvedBranchIds: Array<string | null> = [];
    let presentShiftsCount = 0;

    for (const s of empShifts) {
      const slot = s.timeId ? timeMap[s.timeId] : undefined;
      if (slot) scheduledSlots.push(slot);
      const sBranch = resolveShiftBranchId(s, branchCtx.dailyBranchById);
      const isAttended =
        hasUnboundAtt ||
        empDayAtts.some(
          (a) =>
            (a.shiftId && a.shiftId === s.id) ||
            (Boolean(s.timeId && a.timeId === s.timeId) &&
              (normalizeBranchId(a.branchId) === sBranch || sBranch === null)),
        );
      if (isAttended) {
        presentShiftsCount++;
        continue;
      }
      unresolvedBranchIds.push(sBranch);
      const isCoveredLeave =
        coversAllShiftsByLeave || leaveShiftIds.has(s.id);
      if (isCoveredLeave) {
        if (slot) leaveSlots.push(slot);
      } else if (slot) {
        missingSlots.push(slot);
      }
    }

    const unresolvedCount = missingSlots.length + leaveSlots.length;
    if (unresolvedCount === 0 && presentShiftsCount > 0) continue;
    if (scheduledSlots.length === 0 && presentShiftsCount > 0) continue;

    const matchedLeavesForShifts = empShifts.filter((s) =>
      leaveShiftIds.has(s.id),
    ).length;
    const effectiveMissingCount =
      empShifts.length -
      presentShiftsCount -
      (coversAllShiftsByLeave
        ? empShifts.length - presentShiftsCount
        : matchedLeavesForShifts);
    const leaveOnly =
      !isHoliday &&
      leaveReqs.length > 0 &&
      (coversAllShiftsByLeave || missingSlots.length === 0);

    const recordBranchIds = Array.from(
      new Set(
        unresolvedBranchIds.length > 0
          ? unresolvedBranchIds
          : empShifts.map((s) => resolveShiftBranchId(s, branchCtx.dailyBranchById)),
      ),
    );
    records.push({
      employee: emp,
      profile: item.profile,
      departmentName: (emp.departmentId && deptMap[emp.departmentId]) || "--",
      positionName: (emp.positionId && posMap[emp.positionId]) || "--",
      branchIds: recordBranchIds,
      branchName: formatBranchLabels(
        recordBranchIds,
        branchCtx.branchMap,
        branchCtx.hasCompanyBranches,
      ),
      scheduledSlots:
        missingSlots.length > 0
          ? missingSlots
          : leaveSlots.length > 0
            ? leaveSlots
            : scheduledSlots,
      missingSlots,
      leaveSlots,
      status: isHoliday ? "Holiday" : leaveOnly ? "On Leave" : "Absent",
      isPartial: presentShiftsCount > 0 || (missingSlots.length > 0 && leaveSlots.length > 0),
      scheduledCount: empShifts.length,
      absentCount: isHoliday ? 0 : Math.max(0, Math.max(missingSlots.length, effectiveMissingCount)),
      leaveCount: isHoliday
        ? 0
        : coversAllShiftsByLeave
          ? Math.max(0, empShifts.length - presentShiftsCount)
          : leaveSlots.length,
      date: dayStart,
      dateYmd,
      leaveReason: leaveReq?.employeeReason ?? null,
    });
  }

  return records;
}

export function calculateAbsentRangeRecords(params: {
  startDate: Date;
  endDate: Date;
  employees: Array<{ employee: Employee; profile: Profile | null }>;
  attendances: Attendance[];
  requests: RequestItem[];
  leaveDetails?: LeaveDetail[];
  dailySchedules: DailySchedule[];
  shifts: Shift[];
  timeSchedules: TimeSchedule[];
  holidays: Holiday[];
  branches?: Branch[];
  branchMembersByBranch?: Record<string, string[]>;
  branchId?: string | null;
  departments: Department[];
  positions: Position[];
  scheduleOverrides?: ScheduleOverride[];
  now?: Date;
}): AbsentEmployeeRecord[] {
  const { now = new Date(), startDate, endDate, ...rest } = params;
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  const clampedEnd = endDate.getTime() > todayEnd.getTime() ? todayEnd : endDate;
  if (clampedEnd.getTime() < startDate.getTime()) return [];

  const days = enumerateDates(startDate, clampedEnd);
  return days.flatMap((date) =>
    calculateAbsentRecords({
      ...rest,
      date,
      excludeHolidays: true,
    }),
  );
}

export function countScheduledShiftsInRange(params: {
  startDate: Date;
  endDate: Date;
  employees: Array<{ employee: Employee; profile: Profile | null }>;
  attendances: Attendance[];
  dailySchedules: DailySchedule[];
  shifts: Shift[];
  holidays: Holiday[];
  branches?: Branch[];
  branchMembersByBranch?: Record<string, string[]>;
  branchId?: string | null;
  scheduleOverrides?: ScheduleOverride[];
  now?: Date;
}): number {
  const {
    startDate,
    endDate,
    employees,
    attendances,
    dailySchedules,
    shifts,
    holidays,
    branches = [],
    branchMembersByBranch,
    branchId,
    scheduleOverrides = [],
    now = new Date(),
  } = params;
  const branchCtx = buildBranchContext({
    branches,
    branchMembersByBranch,
    dailySchedules,
    shifts,
    attendances,
    scheduleOverrides,
    branchId,
  });
  const overridesByKey = indexScheduleOverrides(scheduleOverrides);
  const shiftById = Object.fromEntries(shifts.map((s) => [s.id, s]));
  const activeDays = enumerateDates(startDate, endDate).filter(
    (d) =>
      d.getTime() <= now.getTime() &&
      !holidays.some((h) => isHolidayType(h) && holidayCoversDate(h, d)),
  );
  let total = 0;
  activeDays.forEach((d) => {
    const dayName = WEEKDAYS[d.getDay()].toLowerCase();
    const ymd = toYmd(d);
    employees.forEach((item) => {
      const emp = item.employee;
      if (!emp.isActive || emp.isDeleted) return;
      if (!branchCtx.isEligibleEmployee(emp.id)) return;
      if (!isDateWithinEmploymentBounds(emp, d)) return;
      const matchingIds = new Set(
        dailySchedules
          .filter(
            (x) =>
              x.employeeInCompanyId === emp.id &&
              x.dayName?.toLowerCase() === dayName,
          )
          .map((x) => x.id),
      );
      total += effectiveDayShifts(
        shifts.filter((s) => s.dailyId && matchingIds.has(s.dailyId)),
        overridesByKey[`${emp.id}_${ymd}`],
        shiftById,
      ).filter((s) => branchCtx.shiftMatches(emp.id, s)).length;
    });
  });
  return total;
}
