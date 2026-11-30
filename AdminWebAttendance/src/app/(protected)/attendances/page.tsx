"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  WifiOff,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import {
  fetchAttendancesByCompany,
  fetchAttendancesByCompanyDateRange,
} from "@/lib/firebase/repositories/attendance";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchDepartments } from "@/lib/firebase/repositories/org";
import { isDateWithinEmploymentBounds } from "@/lib/domain/reports";
import {
  formatDateDisplay,
  formatTimeDisplay,
  toYmd,
} from "@/lib/utils/time";
import type { Attendance, Department } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

type RangePreset = "today" | "yesterday" | "week" | "month" | "custom" | "all";

function resolveAttendanceRange(
  preset: RangePreset,
  anchorYmd: string,
  customStart: string,
  customEnd: string,
): { start: Date; end: Date } | null {
  if (preset === "all") return null;
  const now = new Date();
  if (preset === "today" || preset === "yesterday") {
    const base = anchorYmd ? new Date(`${anchorYmd}T00:00:00`) : now;
    return {
      start: new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0),
      end: new Date(base.getFullYear(), base.getMonth(), base.getDate(), 23, 59, 59),
    };
  }
  if (preset === "week") {
    const base = anchorYmd ? new Date(`${anchorYmd}T00:00:00`) : now;
    const dow = (base.getDay() + 6) % 7;
    const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() - dow);
    return {
      start: new Date(mon.getFullYear(), mon.getMonth(), mon.getDate(), 0, 0, 0),
      end: new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6, 23, 59, 59),
    };
  }
  if (preset === "month") {
    const base = anchorYmd ? new Date(`${anchorYmd}T00:00:00`) : now;
    return {
      start: new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0),
      end: new Date(base.getFullYear(), base.getMonth() + 1, 0, 23, 59, 59),
    };
  }
  const s = customStart
    ? new Date(`${customStart}T00:00:00`)
    : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
  const e = customEnd
    ? new Date(`${customEnd}T23:59:59`)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  return { start: s, end: e };
}

function normalizeStatusToken(raw?: string | null): string {
  return (raw ?? "").trim().toLowerCase().replace(/[-_]/g, " ");
}

export default function AttendancesPage() {
  const { activeCompany, branches } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [search, setSearch] = useState("");
  const [preset, setPreset] = useState<RangePreset>("today");
  const [anchorDate, setAnchorDate] = useState<string>(() => toYmd(new Date()));
  const [customStart, setCustomStart] = useState<string>(() =>
    toYmd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  const [customEnd, setCustomEnd] = useState<string>(() => toYmd(new Date()));
  const [departmentId, setDepartmentId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [respectWorkBounds, setRespectWorkBounds] = useState(true);

  const range = useMemo(
    () => resolveAttendanceRange(preset, anchorDate, customStart, customEnd),
    [preset, anchorDate, customStart, customEnd],
  );

  const load = async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      const [atts, emps, depts] = await Promise.all([
        range
          ? fetchAttendancesByCompanyDateRange(activeCompany.id, range.start, range.end)
          : fetchAttendancesByCompany(activeCompany.id),
        fetchEmployeesWithProfiles(activeCompany.id),
        fetchDepartments(),
      ]);
      setAttendances(atts);
      setEmployees(emps);
      setDepartments(depts);
    } catch (err) {
      console.error("Failed to load attendances:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id, range?.start.getTime(), range?.end.getTime()]);

  const employeeMap = useMemo(
    () => Object.fromEntries(employees.map((e) => [e.employee.id, e])),
    [employees],
  );
  const branchMap = useMemo(
    () => Object.fromEntries(branches.map((b) => [b.id, b])),
    [branches],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return attendances.filter((a) => {
      const refDate = a.timeIn ?? a.createdAt;
      const emp = a.employeeInCompanyId ? employeeMap[a.employeeInCompanyId] : undefined;
      if (respectWorkBounds && emp && refDate && !isDateWithinEmploymentBounds(emp.employee, refDate)) {
        return false;
      }
      if (departmentId && emp?.employee.departmentId !== departmentId) return false;
      if (branchId === "__hq__" && a.branchId) return false;
      if (branchId && branchId !== "__hq__" && a.branchId !== branchId) return false;

      const normIn = normalizeStatusToken(a.statusIn);
      const normOut = normalizeStatusToken(a.statusOut);
      if (statusFilter === "late" && normIn !== "late") return false;
      if (statusFilter === "ontime" && normIn !== "present" && normIn !== "on time") {
        return false;
      }
      if (statusFilter === "early_out" && normOut !== "earlyout" && normOut !== "early out") {
        return false;
      }
      if (statusFilter === "offline" && !a.isOffline) return false;

      if (q) {
        const name = emp?.profile?.name?.toLowerCase() ?? "";
        const staffId = emp?.employee.staffId?.toLowerCase() ?? "";
        const phone = emp?.profile?.phone?.toLowerCase() ?? "";
        if (!name.includes(q) && !staffId.includes(q) && !phone.includes(q)) return false;
      }
      return true;
    });
  }, [
    attendances,
    employeeMap,
    respectWorkBounds,
    departmentId,
    branchId,
    statusFilter,
    search,
  ]);

  const groupedByDate = useMemo(() => {
    const sorted = [...filtered].sort(
      (a, b) =>
        (b.timeIn ?? b.createdAt)?.getTime() ??
        0 - ((a.timeIn ?? a.createdAt)?.getTime() ?? 0),
    );
    sorted.sort(
      (a, b) =>
        ((b.timeIn ?? b.createdAt)?.getTime() ?? 0) -
        ((a.timeIn ?? a.createdAt)?.getTime() ?? 0),
    );
    const groups: Array<{ dateLabel: string; items: Attendance[] }> = [];
    for (const att of sorted) {
      const ref = att.timeIn ?? att.createdAt;
      const dateLabel = ref ? formatDateDisplay(ref, lang) : t("unknownDate");
      const last = groups[groups.length - 1];
      if (!last || last.dateLabel !== dateLabel) {
        groups.push({ dateLabel, items: [att] });
      } else {
        last.items.push(att);
      }
    }
    return groups;
  }, [filtered, lang, t]);

  const handlePresetChange = (next: RangePreset) => {
    setPreset(next);
    const now = new Date();
    if (next === "today") {
      setAnchorDate(toYmd(now));
    } else if (next === "yesterday") {
      const y = new Date(now.getTime());
      y.setDate(y.getDate() - 1);
      setAnchorDate(toYmd(y));
    } else if (next === "week" || next === "month") {
      setAnchorDate(toYmd(now));
    }
  };

  const shiftAnchor = (delta: number) => {
    const base = anchorDate ? new Date(`${anchorDate}T00:00:00`) : new Date();
    if (preset === "month") {
      base.setMonth(base.getMonth() + delta);
    } else if (preset === "week") {
      base.setDate(base.getDate() + delta * 7);
    } else {
      base.setDate(base.getDate() + delta);
      setPreset("today");
    }
    setAnchorDate(toYmd(base));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("attLogsTitle")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("attLogsSubtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRespectWorkBounds((p) => !p)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              respectWorkBounds
                ? "border-[#007aff]/30 bg-[#007aff]/10 text-[#007aff]"
                : "apple-hairline bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            }`}
          >
            {respectWorkBounds ? t("workDatesActive") : t("allEmploymentDates")}
          </button>
          <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t("refresh")}
          </AppleButton>
        </div>
      </div>

      {/* Presets Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={preset}
          onChange={handlePresetChange}
          options={[
            { value: "today", label: t("today") },
            { value: "yesterday", label: t("yesterday") },
            { value: "week", label: t("thisWeek") },
            { value: "month", label: t("thisMonth") },
            { value: "custom", label: t("custom") },
            { value: "all", label: t("all") },
          ]}
        />
        {range && (
          <p className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
            {formatDateDisplay(range.start, lang)} → {formatDateDisplay(range.end, lang)} · {t("recordsCount", { count: filtered.length })}
          </p>
        )}
      </div>

      {/* Filters Toolbar */}
      <GlassCard padding="sm" className="grid gap-3 md:grid-cols-12 items-end">
        <div className="md:col-span-3">
          <AppleInput
            label={t("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchNameStaffPhone")}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>

        <div className="md:col-span-3">
          {preset === "custom" ? (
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
                {t("anchorDate")} {preset === "all" ? t("allDatesParen") : ""}
              </label>
              <div className="flex items-center gap-1.5">
                <AppleButton
                  variant="secondary"
                  size="sm"
                  onClick={() => shiftAnchor(-1)}
                  disabled={preset === "all"}
                >
                  <ChevronLeft className="h-4 w-4" />
                </AppleButton>
                <input
                  type="date"
                  value={anchorDate}
                  onChange={(e) => {
                    if (preset === "all" || preset === "yesterday") setPreset("today");
                    setAnchorDate(e.target.value);
                  }}
                  className="h-9 flex-1 rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
                />
                <AppleButton
                  variant="secondary"
                  size="sm"
                  onClick={() => shiftAnchor(1)}
                  disabled={preset === "all"}
                >
                  <ChevronRight className="h-4 w-4" />
                </AppleButton>
              </div>
            </div>
          )}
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
            label={t("branches")}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">{t("allBranchesAndHq")}</option>
            <option value="__hq__">{t("mainHq")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </AppleSelect>
        </div>

        <div className="md:col-span-2">
          <AppleSelect
            label={t("status")}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">{t("allStatuses")}</option>
            <option value="ontime">{t("onTimePresent")}</option>
            <option value="late">{t("late")}</option>
            <option value="early_out">{t("earlyOut")}</option>
            <option value="offline">{t("offlineScans")}</option>
          </AppleSelect>
        </div>
      </GlassCard>

      {/* Date-Grouped Results */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : groupedByDate.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-6 w-6" />}
          title={t("noData")}
          subtitle={t("tryAdjustFilters")}
        />
      ) : (
        <div className="space-y-5">
          {groupedByDate.map((group) => (
            <section key={group.dateLabel} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {group.dateLabel}
                </h2>
                <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {t("scansCount", { count: group.items.length })}
                </span>
              </div>

              <GlassCard padding="none" className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b apple-hairline bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        <th className="px-4 py-3 font-semibold">{t("employee")}</th>
                        <th className="px-4 py-3 font-semibold">{t("branches")}</th>
                        <th className="px-4 py-3 font-semibold">{t("checkIn")}</th>
                        <th className="px-4 py-3 font-semibold">{t("checkOut")}</th>
                        <th className="px-4 py-3 font-semibold">{t("tags")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y apple-hairline">
                      {group.items.map((att) => {
                        const emp = att.employeeInCompanyId
                          ? employeeMap[att.employeeInCompanyId]
                          : undefined;
                        const empName = emp?.profile?.name ?? t("employee");
                        const branch = att.branchId ? branchMap[att.branchId] : undefined;
                        return (
                          <tr
                            key={att.id}
                            className="hover:bg-[var(--bg-subtle)] transition-colors"
                          >
                            <td className="px-4 py-3">
                              <Link
                                href={`/attendances/${att.id}`}
                                className="flex items-center gap-2.5 font-semibold text-[var(--text-primary)] hover:text-[#007aff]"
                              >
                                <ProfileAvatar
                                  src={emp?.profile?.profileUrl}
                                  name={empName}
                                  size="sm"
                                />
                                <div>
                                  <span>{empName}</span>
                                  {emp?.employee.staffId && (
                                    <span className="ml-1.5 text-[11px] font-normal text-[var(--text-secondary)]">
                                      #{emp.employee.staffId}
                                    </span>
                                  )}
                                </div>
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-[var(--text-secondary)]">
                              {branch?.name ?? (att.branchId ? att.branchId : activeCompany?.name ?? t("mainHq"))}
                            </td>
                            <td className="px-4 py-3 tabular-nums">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-[var(--text-primary)]">
                                  {formatTimeDisplay(att.timeIn)}
                                </span>
                                {att.statusIn && <StatusBadge label={att.statusIn} />}
                              </div>
                            </td>
                            <td className="px-4 py-3 tabular-nums">
                              {att.timeOut ? (
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-[var(--text-primary)]">
                                    {formatTimeDisplay(att.timeOut)}
                                  </span>
                                  {att.statusOut && <StatusBadge label={att.statusOut} />}
                                </div>
                              ) : (
                                <span className="text-[var(--text-secondary)]">--</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {att.isOffline && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ff9f0a]/15 px-2 py-0.5 text-[10px] font-semibold text-[#b86700] dark:text-[#ffb340]">
                                    <WifiOff className="h-3 w-3" /> {t("statusOffline")}
                                  </span>
                                )}
                                {(att.reasonIn || att.reasonOut) && (
                                  <StatusBadge label={t("reasonAttached")} tone="blue" />
                                )}
                                {(att.isApprovedIn || att.isApprovedOut || att.isApproved) && (
                                  <StatusBadge label={t("approved")} tone="green" />
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </GlassCard>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
