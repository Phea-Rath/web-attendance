"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  UserX,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { fetchAttendancesByCompanyDateRange } from "@/lib/firebase/repositories/attendance";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import {
  fetchLeaveDetailsForRequests,
  fetchRequestsForEmployees,
} from "@/lib/firebase/repositories/request";
import {
  fetchDailySchedulesForCompany,
  fetchScheduleOverrides,
  fetchShiftsForDailies,
  fetchTimeSchedules,
} from "@/lib/firebase/repositories/schedule";
import { fetchDepartments, fetchHolidays, fetchPositions } from "@/lib/firebase/repositories/org";
import { fetchAllCompanyBranchMembers } from "@/lib/firebase/repositories/branch";
import {
  calculateAbsentRangeRecords,
  countScheduledShiftsInRange,
  enumerateDates,
  HQ_BRANCH_FILTER,
  type AbsentEmployeeRecord,
} from "@/lib/domain/reports";
import { formatDateDisplay, toYmd } from "@/lib/utils/time";
import { holidayCoversDate, isHolidayType, type Holiday } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

type AbsentRangeMode = "day" | "week" | "month" | "custom";

function resolveAbsentPeriod(
  mode: AbsentRangeMode,
  anchorYmd: string,
  customStart: string,
  customEnd: string,
) {
  const base = anchorYmd ? new Date(`${anchorYmd}T00:00:00`) : new Date();
  if (mode === "day") {
    return {
      start: new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0),
      end: new Date(base.getFullYear(), base.getMonth(), base.getDate(), 23, 59, 59),
    };
  }
  if (mode === "week") {
    const dow = (base.getDay() + 6) % 7;
    const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() - dow);
    return {
      start: new Date(mon.getFullYear(), mon.getMonth(), mon.getDate(), 0, 0, 0),
      end: new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6, 23, 59, 59),
    };
  }
  if (mode === "month") {
    return {
      start: new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0),
      end: new Date(base.getFullYear(), base.getMonth() + 1, 0, 23, 59, 59),
    };
  }
  const s = customStart
    ? new Date(`${customStart}T00:00:00`)
    : new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0);
  const e = customEnd ? new Date(`${customEnd}T23:59:59`) : base;
  return { start: s, end: e };
}

export default function AbsentsPage() {
  const { activeCompany, branches } = useCompany();
  const { lang, t } = useI18n();

  const [mode, setMode] = useState<AbsentRangeMode>("day");
  const [dateStr, setDateStr] = useState(() => toYmd(new Date()));
  const [customStart, setCustomStart] = useState(() =>
    toYmd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  const [customEnd, setCustomEnd] = useState(() => toYmd(new Date()));
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name?: string | null }>>([]);
  const [holidaysInRange, setHolidaysInRange] = useState<Holiday[]>([]);
  const [rawAbsentData, setRawAbsentData] = useState<{
    emps: EmployeeWithProfile[];
    atts: Awaited<ReturnType<typeof fetchAttendancesByCompanyDateRange>>;
    dailies: Awaited<ReturnType<typeof fetchDailySchedulesForCompany>>;
    shifts: Awaited<ReturnType<typeof fetchShiftsForDailies>>;
    slots: Awaited<ReturnType<typeof fetchTimeSchedules>>;
    holidays: Holiday[];
    depts: Awaited<ReturnType<typeof fetchDepartments>>;
    positions: Awaited<ReturnType<typeof fetchPositions>>;
    overrides: Awaited<ReturnType<typeof fetchScheduleOverrides>>;
    requests: Awaited<ReturnType<typeof fetchRequestsForEmployees>>;
    leaveDetails: Awaited<ReturnType<typeof fetchLeaveDetailsForRequests>>;
    branchMembersByBranch: Record<string, string[]>;
  } | null>(null);

  const period = useMemo(
    () => resolveAbsentPeriod(mode, dateStr, customStart, customEnd),
    [mode, dateStr, customStart, customEnd],
  );

  const load = async () => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    setLoading(true);
    try {
      const [
        emps,
        atts,
        dailies,
        slots,
        holidays,
        depts,
        positions,
        overrides,
        branchMembersByBranch,
      ] = await Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchAttendancesByCompanyDateRange(companyId, period.start, period.end),
        fetchDailySchedulesForCompany(companyId),
        fetchTimeSchedules(),
        fetchHolidays(companyId),
        fetchDepartments(),
        fetchPositions(),
        fetchScheduleOverrides(companyId, toYmd(period.start), toYmd(period.end)),
        fetchAllCompanyBranchMembers(companyId),
      ]);

      const [shifts, requests] = await Promise.all([
        fetchShiftsForDailies(dailies.map((d) => d.id)),
        fetchRequestsForEmployees(emps.map((e) => e.employee.id)),
      ]);
      const leaveDetails = await fetchLeaveDetailsForRequests(requests.map((r) => r.id));

      const rangeHolidays = holidays.filter((h) =>
        isHolidayType(h) &&
        enumerateDates(period.start, period.end).some((d) => holidayCoversDate(h, d)),
      );

      setEmployees(emps);
      setDepartments(depts);
      setHolidaysInRange(rangeHolidays);
      setRawAbsentData({
        emps,
        atts,
        dailies,
        shifts,
        slots,
        holidays,
        depts,
        positions,
        overrides,
        requests,
        leaveDetails,
        branchMembersByBranch,
      });
    } catch (err) {
      console.error("Failed to load absents:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id, period.start.getTime(), period.end.getTime()]);

  const records = useMemo(() => {
    if (!rawAbsentData) return [];
    return calculateAbsentRangeRecords({
      startDate: period.start,
      endDate: period.end,
      employees: rawAbsentData.emps,
      attendances: rawAbsentData.atts,
      requests: rawAbsentData.requests,
      leaveDetails: rawAbsentData.leaveDetails,
      dailySchedules: rawAbsentData.dailies,
      shifts: rawAbsentData.shifts,
      timeSchedules: rawAbsentData.slots,
      holidays: rawAbsentData.holidays,
      branches,
      branchMembersByBranch: rawAbsentData.branchMembersByBranch,
      branchId: branchId || null,
      departments: rawAbsentData.depts,
      positions: rawAbsentData.positions,
      scheduleOverrides: rawAbsentData.overrides,
    });
  }, [rawAbsentData, branches, branchId, period.start, period.end]);

  const totalScheduledShiftsCount = useMemo(() => {
    if (!rawAbsentData) return 0;
    return countScheduledShiftsInRange({
      startDate: period.start,
      endDate: period.end,
      employees: rawAbsentData.emps,
      attendances: rawAbsentData.atts,
      dailySchedules: rawAbsentData.dailies,
      shifts: rawAbsentData.shifts,
      holidays: rawAbsentData.holidays,
      branches,
      branchMembersByBranch: rawAbsentData.branchMembersByBranch,
      branchId: branchId || null,
      scheduleOverrides: rawAbsentData.overrides,
    });
  }, [rawAbsentData, branches, branchId, period.start, period.end]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (departmentId && r.employee.departmentId !== departmentId) return false;
      if (employeeId && r.employee.id !== employeeId) return false;
      if (q) {
        const name = r.profile?.name?.toLowerCase() ?? "";
        const staffId = r.employee.staffId?.toLowerCase() ?? "";
        if (!name.includes(q) && !staffId.includes(q)) return false;
      }
      return true;
    });
  }, [records, departmentId, employeeId, search]);

  const groupedByDate = useMemo(() => {
    const groups: Array<{ dateLabel: string; dateYmd: string; items: AbsentEmployeeRecord[] }> = [];
    const sorted = [...filtered].sort(
      (a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0),
    );
    for (const rec of sorted) {
      const ymd = rec.dateYmd ?? "";
      const dateLabel = rec.date ? formatDateDisplay(rec.date, lang) : ymd;
      const last = groups[groups.length - 1];
      if (!last || last.dateYmd !== ymd) {
        groups.push({ dateLabel, dateYmd: ymd, items: [rec] });
      } else {
        last.items.push(rec);
      }
    }
    return groups;
  }, [filtered, lang]);

  const metrics = useMemo(() => {
    const absentRows = filtered.filter((r) => r.status === "Absent");
    const leaveRows = filtered.filter((r) => r.status === "On Leave");
    const absentShifts = filtered.reduce((acc, r) => acc + (r.absentCount ?? 0), 0);
    const leaveShifts = filtered.reduce((acc, r) => acc + (r.leaveCount ?? 0), 0);
    const denom = Math.max(totalScheduledShiftsCount, absentShifts + leaveShifts, 1);
    const presentShifts = Math.max(0, denom - absentShifts - leaveShifts);
    return {
      absentDays: absentRows.length,
      leaveDays: leaveRows.length,
      absentShifts,
      leaveShifts,
      presentShifts,
      denom,
    };
  }, [filtered, totalScheduledShiftsCount]);

  const selectedEmployeeInfo = useMemo(
    () => employees.find((e) => e.employee.id === employeeId) ?? null,
    [employees, employeeId],
  );

  const shiftAnchor = (delta: number) => {
    const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
    if (mode === "month") base.setMonth(base.getMonth() + delta);
    else if (mode === "week") base.setDate(base.getDate() + delta * 7);
    else base.setDate(base.getDate() + delta);
    setDateStr(toYmd(base));
  };

  const radius = 34;
  const circ = 2 * Math.PI * radius;
  const presentArc = (metrics.presentShifts / metrics.denom) * circ;
  const leaveArc = (metrics.leaveShifts / metrics.denom) * circ;
  const absentArc = (metrics.absentShifts / metrics.denom) * circ;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("absTitle")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("absSubtitle")}
          </p>
        </div>
        <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          {t("refresh")}
        </AppleButton>
      </div>

      {/* Period Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: "day", label: t("day") },
            { value: "week", label: t("week") },
            { value: "month", label: t("thisMonth") },
            { value: "custom", label: t("custom") },
          ]}
        />
        <p className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
          {formatDateDisplay(period.start, lang)} → {formatDateDisplay(period.end, lang)}
        </p>
      </div>

      {/* Filters */}
      <GlassCard padding="sm" className="grid gap-3 md:grid-cols-12 items-end">
        <div className="md:col-span-3">
          <AppleInput
            label={t("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchNameStaffId")}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>

        <div className="md:col-span-3">
          {mode === "custom" ? (
            <div className="grid grid-cols-2 gap-1.5">
              <AppleInput
                label={t("from")}
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <AppleInput
                label={t("to")}
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t("anchorDate")}
              </label>
              <div className="flex items-center gap-1.5">
                <AppleButton variant="secondary" size="sm" onClick={() => shiftAnchor(-1)}>
                  <ChevronLeft className="h-4 w-4" />
                </AppleButton>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="h-9 flex-1 rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-3 text-xs"
                />
                <AppleButton variant="secondary" size="sm" onClick={() => shiftAnchor(1)}>
                  <ChevronRight className="h-4 w-4" />
                </AppleButton>
              </div>
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <AppleSelect
            label={t("branches")}
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setEmployeeId("");
            }}
          >
            <option value="">{t("allBranchesAndHq")}</option>
            <option value={HQ_BRANCH_FILTER}>{t("mainHq")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </AppleSelect>
        </div>

        <div className="md:col-span-2">
          <AppleSelect
            label={t("department")}
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">{t("allDepartments")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </AppleSelect>
        </div>

        <div className="md:col-span-2">
          <AppleSelect
            label={t("employee")}
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
          >
            <option value="">{t("allEmployees")}</option>
            {employees.map((e) => (
              <option key={e.employee.id} value={e.employee.id}>
                {e.profile?.name ?? e.employee.staffId ?? t("employee")}
              </option>
            ))}
          </AppleSelect>
        </div>
      </GlassCard>

      {/* Work Period Banner when filtering specific employee */}
      {selectedEmployeeInfo && (
        <GlassCard padding="sm" className="flex flex-wrap items-center justify-between gap-2 bg-[var(--link)]/6 border-[var(--link)]/20 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Calendar className="h-4 w-4 text-[var(--link)]" />
            <span>
              {t("absWorkPeriodFor")}{" "}
              <strong>{selectedEmployeeInfo.profile?.name ?? t("employee")}</strong>:{" "}
              {selectedEmployeeInfo.employee.startWorkDate
                ? formatDateDisplay(selectedEmployeeInfo.employee.startWorkDate, lang)
                : t("noStartDate")}
              {" → "}
              {selectedEmployeeInfo.employee.endWorkDate
                ? formatDateDisplay(selectedEmployeeInfo.employee.endWorkDate, lang)
                : t("presentNow")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setEmployeeId("")}
            className="font-semibold text-[var(--link)] hover:underline cursor-pointer"
          >
            {t("clearFilter")}
          </button>
        </GlassCard>
      )}

      {/* Holiday Notice */}
      {holidaysInRange.length > 0 && (
        <GlassCard padding="sm" className="flex flex-wrap items-center gap-2 border-[#C6A033]/30 bg-[#C6A033]/10 text-xs">
          <StatusBadge label={t("publicHoliday")} tone="gold" />
          <span className="text-[var(--text-primary)]">
            {t("absHolidaysExcluded")}{" "}
            {holidaysInRange.map((h) => h.holidayName).filter(Boolean).join(", ")}
          </span>
        </GlassCard>
      )}

      {/* Summary Stats + Compliance Donut */}
      <div className="grid gap-4 md:grid-cols-12">
        <GlassCard padding="sm" className="md:col-span-3">
          <p className="text-xs text-[var(--text-secondary)]">{t("absAffectedEntries")}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {filtered.length}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
            {t("absMissedShifts", { count: metrics.absentShifts + metrics.leaveShifts })}
          </p>
        </GlassCard>
        <GlassCard padding="sm" className="md:col-span-3">
          <p className="text-xs text-[var(--text-secondary)]">{t("absent")}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#ff3b30]">
            {t("absDays", { count: metrics.absentDays })}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
            {t("absUnexcusedShifts", { count: metrics.absentShifts })}
          </p>
        </GlassCard>
        <GlassCard padding="sm" className="md:col-span-3">
          <p className="text-xs text-[var(--text-secondary)]">{t("approvedLeave")}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--link)]">
            {t("absDays", { count: metrics.leaveDays })}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
            {t("absLeaveShifts", { count: metrics.leaveShifts })}
          </p>
        </GlassCard>
        <GlassCard padding="sm" className="md:col-span-3 flex items-center gap-3">
          <svg className="h-20 w-20 -rotate-90 shrink-0" viewBox="0 0 84 84">
            <circle cx="42" cy="42" r={radius} fill="none" stroke="currentColor" strokeWidth="9" className="text-black/8 dark:text-white/10" />
            <circle cx="42" cy="42" r={radius} fill="none" stroke="#34c759" strokeWidth="9" strokeDasharray={`${presentArc} ${circ}`} strokeDashoffset={0} />
            <circle cx="42" cy="42" r={radius} fill="none" stroke="var(--link)" strokeWidth="9" strokeDasharray={`${leaveArc} ${circ}`} strokeDashoffset={-presentArc} />
            <circle cx="42" cy="42" r={radius} fill="none" stroke="#ff3b30" strokeWidth="9" strokeDasharray={`${absentArc} ${circ}`} strokeDashoffset={-(presentArc + leaveArc)} />
          </svg>
          <div className="space-y-1 text-[11px] tabular-nums">
            <p className="font-semibold text-[var(--text-primary)]">{t("absShiftSplit")}</p>
            <p className="text-[#34c759]">{t("labelValue", { label: t("present"), value: metrics.presentShifts })}</p>
            <p className="text-[var(--link)]">{t("labelValue", { label: t("leave"), value: metrics.leaveShifts })}</p>
            <p className="text-[#ff3b30]">{t("labelValue", { label: t("absent"), value: metrics.absentShifts })}</p>
          </div>
        </GlassCard>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : groupedByDate.length === 0 ? (
        <EmptyState
          icon={<UserX className="h-6 w-6 text-[#34c759]" />}
          title={t("absAllAttended")}
          subtitle={t("absAllAttendedSub")}
        />
      ) : (
        <div className="space-y-5">
          {groupedByDate.map((group) => (
            <section key={group.dateYmd || group.dateLabel} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {group.dateLabel}
                </h2>
                <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {t("employeesCount", { count: group.items.length })}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {group.items.map((rec) => {
                  const name = rec.profile?.name ?? t("employee");
                  return (
                    <GlassCard
                      key={`${group.dateYmd}_${rec.employee.id}`}
                      className="flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ProfileAvatar
                          src={rec.profile?.profileUrl}
                          name={name}
                          size="md"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/employees/${rec.employee.id}`}
                            className="truncate text-sm font-bold text-[var(--text-primary)] hover:text-[var(--link)]"
                          >
                            {name}
                          </Link>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {rec.departmentName} · {rec.positionName}
                            {rec.branchName && rec.branchName !== "--" ? ` · ${rec.branchName}` : ""}
                          </p>
                          <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                            {t("missed")}{" "}
                            {rec.scheduledSlots
                              .map((s) => `${s.startTime ?? ""} - ${s.endTime ?? ""}`)
                              .join(", ")}
                          </p>
                          {rec.leaveReason && (
                            <p className="mt-0.5 text-xs text-[var(--link)]">
                              {t("reasonValue", { reason: rec.leaveReason })}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <StatusBadge
                          label={rec.status}
                          tone={
                            rec.status === "Absent"
                              ? "red"
                              : rec.status === "On Leave"
                                ? "blue"
                                : "gold"
                          }
                        />
                        {rec.isPartial && (
                          <StatusBadge label={t("partialDay")} tone="orange" />
                        )}
                      </div>
                    </GlassCard>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
