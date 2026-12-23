"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  Calendar,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  Share2,
  Star,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchAttendanceRequestsByCompany,
  fetchAttendancesByCompanyDateRange,
} from "@/lib/firebase/repositories/attendance";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import {
  fetchLeaveDetailsForRequests,
  fetchRequestsForEmployees,
  fetchTimeRangeDetailsForRequests,
  formatRequestTypeLabel,
  normalizeRequestType,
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
  buildDailyStatusTrend,
  calculateEmployeeSummaries,
  HQ_BRANCH_FILTER,
  type ReportEmployeeSummary,
} from "@/lib/domain/reports";
import {
  exportCompanyReportExcel,
  exportCompanySummaryExcel,
} from "@/lib/export/excelExport";
import {
  buildCompanyReportPdfBlob,
  buildCompanySummaryPdfBlob,
  ensurePdfFontsLoaded,
  exportCompanyReportPdf,
  exportCompanySummaryPdf,
} from "@/lib/export/pdfExport";
import { tryNativeShare } from "@/lib/utils/webShare";
import { formatDateDisplay, isSameDay, toYmd } from "@/lib/utils/time";
import type { RequestItem } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleSelect } from "@/components/ui/AppleInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import {
  ShareSheetModal,
  type SharePayloadData,
} from "@/components/ui/ShareSheetModal";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

type PeriodKey = "ThisMonth" | "LastMonth" | "ThisWeek" | "Today" | "ThisYear" | "Custom";

function resolvePeriodDates(period: PeriodKey, customStart: string, customEnd: string) {
  const now = new Date();
  if (period === "Today") {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59),
    };
  }
  if (period === "ThisWeek") {
    const dayOfWeek = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
    return {
      start: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 0, 0, 0),
      end: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6, 23, 59, 59),
    };
  }
  if (period === "LastMonth") {
    return {
      start: new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59),
    };
  }
  if (period === "ThisYear") {
    return {
      start: new Date(now.getFullYear(), 0, 1, 0, 0, 0),
      end: new Date(now.getFullYear(), 11, 31, 23, 59, 59),
    };
  }
  if (period === "Custom") {
    const s = customStart
      ? new Date(`${customStart}T00:00:00`)
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const e = customEnd ? new Date(`${customEnd}T23:59:59`) : now;
    return { start: s, end: e };
  }
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59),
  };
}

export default function ReportsPage() {
  const toast = useToast();
  const { activeCompany, branches } = useCompany();
  const { lang, t } = useI18n();

  const [period, setPeriod] = useState<PeriodKey>("ThisMonth");
  const [customStart, setCustomStart] = useState(() =>
    toYmd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  const [customEnd, setCustomEnd] = useState(() => toYmd(new Date()));
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [viewTab, setViewTab] = useState<
    "overview" | "summary" | "requests" | "details" | "top"
  >("overview");
  const [reqTypeFilter, setReqTypeFilter] = useState("");
  const [reqStatusFilter, setReqStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [summaryMenuOpen, setSummaryMenuOpen] = useState(false);
  const [shareData, setShareData] = useState<SharePayloadData | null>(null);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name?: string | null }>>([]);
  const [allRequests, setAllRequests] = useState<RequestItem[]>([]);
  const [rawDataset, setRawDataset] = useState<{
    emps: EmployeeWithProfile[];
    atts: Awaited<ReturnType<typeof fetchAttendancesByCompanyDateRange>>;
    attReqs: Awaited<ReturnType<typeof fetchAttendanceRequestsByCompany>>;
    dailies: Awaited<ReturnType<typeof fetchDailySchedulesForCompany>>;
    shifts: Awaited<ReturnType<typeof fetchShiftsForDailies>>;
    timeSlots: Awaited<ReturnType<typeof fetchTimeSchedules>>;
    holidays: Awaited<ReturnType<typeof fetchHolidays>>;
    depts: Awaited<ReturnType<typeof fetchDepartments>>;
    positions: Awaited<ReturnType<typeof fetchPositions>>;
    overrides: Awaited<ReturnType<typeof fetchScheduleOverrides>>;
    requests: RequestItem[];
    timeRangeDetails: Awaited<ReturnType<typeof fetchTimeRangeDetailsForRequests>>;
    leaveDetails: Awaited<ReturnType<typeof fetchLeaveDetailsForRequests>>;
    branchMembersByBranch: Record<string, string[]>;
  } | null>(null);

  const range = useMemo(
    () => resolvePeriodDates(period, customStart, customEnd),
    [period, customStart, customEnd],
  );

  const loadReport = async () => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    setLoading(true);
    try {
      const [
        emps,
        atts,
        attReqs,
        dailies,
        timeSlots,
        holidays,
        depts,
        positions,
        overrides,
        branchMembersByBranch,
      ] = await Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchAttendancesByCompanyDateRange(companyId, range.start, range.end),
        fetchAttendanceRequestsByCompany(companyId),
        fetchDailySchedulesForCompany(companyId),
        fetchTimeSchedules(),
        fetchHolidays(companyId),
        fetchDepartments(),
        fetchPositions(),
        fetchScheduleOverrides(companyId, toYmd(range.start), toYmd(range.end)),
        fetchAllCompanyBranchMembers(companyId),
      ]);

      const empIds = emps.map((e) => e.employee.id);
      const [shifts, requests] = await Promise.all([
        fetchShiftsForDailies(dailies.map((d) => d.id)),
        fetchRequestsForEmployees(empIds),
      ]);
      const reqIds = requests.map((r) => r.id);
      const [timeRangeDetails, leaveDetails] = await Promise.all([
        fetchTimeRangeDetailsForRequests(reqIds),
        fetchLeaveDetailsForRequests(reqIds),
      ]);

      setEmployees(emps);
      setDepartments(depts);
      setAllRequests(requests);
      setRawDataset({
        emps,
        atts,
        attReqs,
        dailies,
        shifts,
        timeSlots,
        holidays,
        depts,
        positions,
        overrides,
        requests,
        timeRangeDetails,
        leaveDetails,
        branchMembersByBranch,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void ensurePdfFontsLoaded();
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadReport();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id, range.start.getTime(), range.end.getTime()]);

  const summaries = useMemo(() => {
    if (!rawDataset) return [];
    const profilesByUserId: Record<string, NonNullable<EmployeeWithProfile["profile"]>> = {};
    rawDataset.emps.forEach((e) => {
      if (e.employee.userId && e.profile) {
        profilesByUserId[e.employee.userId] = e.profile;
      }
    });
    return calculateEmployeeSummaries({
      startDate: range.start,
      endDate: range.end,
      employees: rawDataset.emps.map((e) => e.employee),
      profilesByUserId,
      attendances: rawDataset.atts,
      requests: rawDataset.requests,
      leaveDetails: rawDataset.leaveDetails,
      attendanceRequests: rawDataset.attReqs,
      timeRangeDetails: rawDataset.timeRangeDetails,
      dailySchedules: rawDataset.dailies,
      shifts: rawDataset.shifts,
      timeSchedules: rawDataset.timeSlots,
      holidays: rawDataset.holidays,
      branches,
      branchMembersByBranch: rawDataset.branchMembersByBranch,
      branchId: branchFilter || null,
      departments: rawDataset.depts,
      positions: rawDataset.positions,
      scheduleOverrides: rawDataset.overrides,
    });
  }, [rawDataset, branches, branchFilter, range.start, range.end]);

  const branchEmployeeIds = useMemo(
    () => new Set(summaries.map((s) => s.employeeInCompanyId)),
    [summaries],
  );

  const branchLabel = useMemo(() => {
    if (!branchFilter) return undefined;
    if (branchFilter === HQ_BRANCH_FILTER) return t("mainHq");
    return branches.find((b) => b.id === branchFilter)?.name;
  }, [branchFilter, branches, t]);

  const empMap = useMemo(
    () => Object.fromEntries(employees.map((e) => [e.employee.id, e])),
    [employees],
  );

  const visibleEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (branchFilter && !branchEmployeeIds.has(e.employee.id)) return false;
      if (departmentFilter && e.employee.departmentId !== departmentFilter) return false;
      return true;
    });
  }, [employees, branchFilter, branchEmployeeIds, departmentFilter]);

  const filteredSummaries = useMemo(() => {
    return summaries.filter((s) => {
      if (employeeFilter && s.employeeInCompanyId !== employeeFilter) return false;
      if (departmentFilter) {
        const emp = empMap[s.employeeInCompanyId];
        if (emp?.employee.departmentId !== departmentFilter) return false;
      }
      return true;
    });
  }, [summaries, employeeFilter, departmentFilter, empMap]);

  const filteredRequests = useMemo(() => {
    return allRequests.filter((r) => {
      if (branchFilter && (!r.employeeInCompanyId || !branchEmployeeIds.has(r.employeeInCompanyId))) {
        return false;
      }
      if (employeeFilter && r.employeeInCompanyId !== employeeFilter) return false;
      if (departmentFilter) {
        const emp = r.employeeInCompanyId ? empMap[r.employeeInCompanyId] : undefined;
        if (emp?.employee.departmentId !== departmentFilter) return false;
      }
      const ref = r.startDate ?? r.createdAt;
      if (ref) {
        const rEnd = r.endDate ?? ref;
        if (rEnd.getTime() < range.start.getTime() || ref.getTime() > range.end.getTime()) {
          return false;
        }
      }
      if (reqTypeFilter && normalizeRequestType(r.type) !== reqTypeFilter) return false;
      if (reqStatusFilter && r.status.toLowerCase() !== reqStatusFilter) return false;
      return true;
    });
  }, [
    allRequests,
    branchFilter,
    branchEmployeeIds,
    employeeFilter,
    departmentFilter,
    empMap,
    range,
    reqTypeFilter,
    reqStatusFilter,
  ]);

  const requestOverview = useMemo(() => {
    const scoped = allRequests.filter((r) => {
      if (branchFilter && (!r.employeeInCompanyId || !branchEmployeeIds.has(r.employeeInCompanyId))) {
        return false;
      }
      if (employeeFilter && r.employeeInCompanyId !== employeeFilter) return false;
      if (departmentFilter) {
        const emp = r.employeeInCompanyId ? empMap[r.employeeInCompanyId] : undefined;
        if (emp?.employee.departmentId !== departmentFilter) return false;
      }
      const ref = r.startDate ?? r.createdAt;
      if (!ref) return false;
      const rEnd = r.endDate ?? ref;
      return rEnd.getTime() >= range.start.getTime() && ref.getTime() <= range.end.getTime();
    });
    return {
      leave: scoped.filter((r) => normalizeRequestType(r.type) === "leave").length,
      ot: scoped.filter((r) => normalizeRequestType(r.type) === "over_time").length,
      ooo: scoped.filter((r) => normalizeRequestType(r.type) === "out_of_office").length,
      approved: scoped.filter((r) => r.status.toLowerCase() === "approved").length,
      pending: scoped.filter((r) => r.status.toLowerCase() === "pending").length,
      rejected: scoped.filter((r) => r.status.toLowerCase() === "rejected").length,
    };
  }, [allRequests, branchFilter, branchEmployeeIds, employeeFilter, departmentFilter, empMap, range]);

  const totals = useMemo(() => {
    return filteredSummaries.reduce(
      (acc, s) => ({
        workingDays: acc.workingDays + s.workingDays,
        totalShifts: acc.totalShifts + s.scheduledShiftsCount,
        present: acc.present + s.presentDays,
        onTimeShifts: acc.onTimeShifts + s.onTimeShiftCount,
        late: acc.late + s.lateCount,
        lateMin: acc.lateMin + s.lateMinutes,
        earlyTimes: acc.earlyTimes + s.earlyTimes,
        earlyMin: acc.earlyMin + s.earlyMinutes,
        earlyOut: acc.earlyOut + s.earlyOutCount,
        earlyOutMin: acc.earlyOutMin + s.earlyOutMinutes,
        absent: acc.absent + s.absentCount,
        leave: Math.round((acc.leave + s.leaveCount) * 1000) / 1000,
        otHours: Math.round((acc.otHours + s.otHours) * 100) / 100,
      }),
      {
        workingDays: 0,
        totalShifts: 0,
        present: 0,
        onTimeShifts: 0,
        late: 0,
        lateMin: 0,
        earlyTimes: 0,
        earlyMin: 0,
        earlyOut: 0,
        earlyOutMin: 0,
        absent: 0,
        leave: 0,
        otHours: 0,
      },
    );
  }, [filteredSummaries]);

  const dailyTrend = useMemo(
    () =>
      buildDailyStatusTrend({
        startDate: range.start,
        endDate: range.end,
        summaries: filteredSummaries,
      }),
    [range, filteredSummaries],
  );

  const periodLabel = `${toYmd(range.start)} to ${toYmd(range.end)}`;
  const selectedEmployeeInfo = employeeFilter ? empMap[employeeFilter] : undefined;

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      await exportCompanyReportExcel({
        companyName: activeCompany?.name ?? t("company"),
        periodLabel,
        branchLabel,
        summaries: filteredSummaries,
      });
      toast.success(t("excelDownloaded"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("excelExportFailed"));
    } finally {
      setExporting(false);
    }
  };

  const handleShareExcel = async () => {
    setExporting(true);
    try {
      const companyName = activeCompany?.name ?? t("company");
      const pdfBuilder =
        viewTab === "summary" ? buildCompanySummaryPdfBlob : buildCompanyReportPdfBlob;
      const { blob, filename, file } = await pdfBuilder({
        companyName,
        companyLogoUrl: activeCompany?.logo,
        companyAddress: activeCompany?.address,
        companyPhone: activeCompany?.phone,
        companyCode: activeCompany?.code,
        periodLabel,
        branchLabel,
        startDate: range.start,
        endDate: range.end,
        summaries: filteredSummaries,
        lang,
      });

      const summaryText = [
        `${t("period")}: ${periodLabel}${branchLabel ? ` (${branchLabel})` : ""}`,
        `${t("employees")}: ${filteredSummaries.length}`,
        `${t("workingDays")}: ${totals.workingDays} · ${t("present")}: ${totals.present}`,
        `${t("late")}: ${totals.late} (${totals.lateMin}m) · ${t("absent")}: ${totals.absent} · ${t("leave")}: ${totals.leave} · ${t("overtime")}: ${totals.otHours}h`,
      ].join("\n");

      const nativeOutcome = await tryNativeShare({
        title: `${companyName} — ${viewTab === "summary" ? t("employeeSummary") : t("reports")}`,
        text: summaryText,
        file,
      });

      if (nativeOutcome === "unsupported") {
        setShareData({
          title: `${companyName} — ${t("shareReport")}`,
          text: summaryText,
          file,
          blob,
          fileName: filename,
          secondaryAction: {
            label: viewTab === "summary" ? t("summaryExcel") : t("shareExcelFile"),
            icon: "excel",
            onClick: viewTab === "summary" ? handleExportSummaryExcel : handleExportExcel,
          },
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("excelShareFailed"));
    } finally {
      setExporting(false);
    }
  };

  const handleExportSummaryPdf = async () => {
    setSummaryMenuOpen(false);
    setExporting(true);
    try {
      await exportCompanySummaryPdf({
        companyName: activeCompany?.name ?? t("company"),
        companyLogoUrl: activeCompany?.logo,
        companyAddress: activeCompany?.address,
        companyPhone: activeCompany?.phone,
        companyCode: activeCompany?.code,
        periodLabel,
        branchLabel,
        startDate: range.start,
        endDate: range.end,
        summaries: filteredSummaries,
        lang,
      });
      toast.success(t("pdfDownloaded"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("pdfExportFailed"));
    } finally {
      setExporting(false);
    }
  };

  const handleExportSummaryExcel = async () => {
    setSummaryMenuOpen(false);
    setExporting(true);
    try {
      await exportCompanySummaryExcel({
        companyName: activeCompany?.name ?? t("company"),
        periodLabel,
        branchLabel,
        summaries: filteredSummaries,
      });
      toast.success(t("excelDownloaded"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("excelExportFailed"));
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportCompanyReportPdf({
        companyName: activeCompany?.name ?? t("company"),
        companyLogoUrl: activeCompany?.logo,
        companyAddress: activeCompany?.address,
        companyPhone: activeCompany?.phone,
        companyCode: activeCompany?.code,
        periodLabel,
        branchLabel,
        startDate: range.start,
        endDate: range.end,
        summaries: filteredSummaries,
        lang,
      });
      toast.success(t("pdfDownloaded"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("pdfExportFailed"));
    } finally {
      setExporting(false);
    }
  };

  const topPerformers = useMemo(
    () => [...filteredSummaries].sort((a, b) => b.ratingStar - a.ratingStar),
    [filteredSummaries],
  );

  const flatLogs = useMemo(() => {
    return filteredSummaries
      .flatMap((s) =>
        s.dailyLogs.map((log) => ({
          ...log,
          empName: log.empName ?? s.name,
          staffId: log.staffId ?? s.staffId,
        })),
      )
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [filteredSummaries]);

  const donutDenom = Math.max(
    totals.onTimeShifts + totals.late + totals.earlyOut + totals.leave + totals.absent,
    1,
  );
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const segPresent = (totals.onTimeShifts / donutDenom) * donutCirc;
  const segLate = (totals.late / donutDenom) * donutCirc;
  const segEarlyOut = (totals.earlyOut / donutDenom) * donutCirc;
  const segLeave = (totals.leave / donutDenom) * donutCirc;
  const segAbsent = (totals.absent / donutDenom) * donutCirc;
  const onTimePct = Math.round((totals.onTimeShifts / Math.max(totals.totalShifts, 1)) * 100);

  const trendBars = useMemo(() => {
    const subset = dailyTrend.filter(
      (d) =>
        d.onTime + d.late + d.earlyOut + d.leave + d.absent > 0 ||
        isSameDay(d.date, new Date()),
    );
    return (subset.length > 0 ? subset : dailyTrend).slice(-14);
  }, [dailyTrend]);

  const maxDailyStack = Math.max(
    1,
    ...trendBars.map((d) => d.onTime + d.late + d.leave + d.absent),
  );

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("reports")} &amp; Analytics
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {activeCompany?.name}{branchLabel ? ` · ${branchLabel}` : ""} · {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={loadReport}
            loading={loading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("refresh")}
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={handleShareExcel}
            loading={exporting}
          >
            <Share2 className="h-3.5 w-3.5" />
            {t("share")}
          </AppleButton>
          <AppleButton
            variant="primary"
            size="sm"
            onClick={handleExportExcel}
            loading={exporting}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {t("excel")}
          </AppleButton>
          <AppleButton variant="gold" size="sm" onClick={handleExportPdf} loading={exporting}>
            <Download className="h-3.5 w-3.5" />
            {t("exportPdf")}
          </AppleButton>
          {/* <div className="relative">
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() => setSummaryMenuOpen((prev) => !prev)}
              loading={exporting}
            >
              <FileText className="h-3.5 w-3.5" />
              {t("exportSummary")}
              <ChevronDown className="h-3.5 w-3.5" />
            </AppleButton>
            {summaryMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setSummaryMenuOpen(false)}
                />
                <div className="glass-panel absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-2xl border apple-hairline p-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => void handleExportSummaryPdf()}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[#C6A033]" />
                    {t("summaryPdf")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportSummaryExcel()}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--link)]" />
                    {t("summaryExcel")}
                  </button>
                </div>
              </>
            )}
          </div>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" />
            {t("printReport")}
          </AppleButton> */}
        </div>
      </div>

      {/* Period + Filters Bar */}
      <GlassCard padding="sm" className="grid gap-3 md:grid-cols-12 items-end print:hidden">
        <div className="md:col-span-3">
          <AppleSelect
            label={t("period")}
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodKey)}
          >
            <option value="ThisMonth">{t("thisMonth")}</option>
            <option value="LastMonth">{t("lastMonth")}</option>
            <option value="ThisWeek">{t("thisWeek")}</option>
            <option value="Today">{t("today")}</option>
            <option value="ThisYear">{t("thisYear")}</option>
            <option value="Custom">{t("customRange")}</option>
          </AppleSelect>
        </div>

        {period === "Custom" && (
          <>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t("start")}
              </label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-10 w-full rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-3 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t("end")}
              </label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-10 w-full rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-3 text-xs"
              />
            </div>
          </>
        )}

        <div className={period === "Custom" ? "md:col-span-2" : "md:col-span-3"}>
          <AppleSelect
            label={t("branches")}
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value);
              setEmployeeFilter("");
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

        <div className={period === "Custom" ? "md:col-span-2" : "md:col-span-3"}>
          <AppleSelect
            label={t("department")}
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setEmployeeFilter("");
            }}
          >
            <option value="">{t("allDepartments")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </AppleSelect>
        </div>

        <div className={period === "Custom" ? "md:col-span-3" : "md:col-span-3"}>
          <AppleSelect
            label={t("employee")}
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
          >
            <option value="">All Employees ({visibleEmployees.length})</option>
            {visibleEmployees.map((e) => (
              <option key={e.employee.id} value={e.employee.id}>
                {e.profile?.name ?? e.employee.staffId ?? e.employee.id}
              </option>
            ))}
          </AppleSelect>
        </div>
      </GlassCard>

      {/* Interactive Employee Selector Chips */}
      {visibleEmployees.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 print:hidden">
          <button
            type="button"
            onClick={() => setEmployeeFilter("")}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              employeeFilter === ""
                ? "border-[var(--brand)] bg-[var(--brand)] text-white dark:border-[var(--brand-fill-dark)] dark:bg-[var(--brand-fill-dark)]"
                : "apple-hairline bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {t("allStaffCount", { count: visibleEmployees.length })}
          </button>
          {visibleEmployees.map((item) => {
            const selected = employeeFilter === item.employee.id;
            const name = item.profile?.name ?? item.employee.staffId ?? t("staff");
            return (
              <button
                key={item.employee.id}
                type="button"
                onClick={() =>
                  setEmployeeFilter(selected ? "" : item.employee.id)
                }
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  selected
                    ? "border-[var(--brand)] bg-[var(--brand)] text-white dark:border-[var(--brand-fill-dark)] dark:bg-[var(--brand-fill-dark)]"
                    : "apple-hairline bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <ProfileAvatar
                  src={item.profile?.profileUrl}
                  name={name}
                  size="sm"
                />
                <span>{name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Employee Work Period Banner */}
      {selectedEmployeeInfo && (
        <GlassCard
          padding="sm"
          className="flex flex-wrap items-center justify-between gap-2 bg-[var(--link)]/6 border-[var(--link)]/20 text-xs"
        >
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Calendar className="h-4 w-4 text-[var(--link)]" />
            <span>
              <strong>{selectedEmployeeInfo.profile?.name ?? t("employee")}</strong> · {t("workPeriod")}:{" "}
              {selectedEmployeeInfo.employee.startWorkDate
                ? formatDateDisplay(selectedEmployeeInfo.employee.startWorkDate, lang)
                : t("noStartDate")}
              {" → "}
              {selectedEmployeeInfo.employee.endWorkDate
                ? formatDateDisplay(selectedEmployeeInfo.employee.endWorkDate, lang)
                : t("presentNow")}
            </span>
          </div>
          {filteredSummaries[0] && (
            <StatusBadge
              label={`★ ${filteredSummaries[0].ratingStar.toFixed(1)} (${filteredSummaries[0].compliancePct}%)`}
              tone="gold"
            />
          )}
        </GlassCard>
      )}

      <div className="print:hidden">
        <SegmentedControl
          value={viewTab}
          onChange={setViewTab}
          options={[
            { value: "overview", label: t("repOverviewCharts") },
            { value: "summary", label: t("employeeSummary"), count: filteredSummaries.length },
            { value: "requests", label: t("requests"), count: filteredRequests.length },
            { value: "details", label: t("repDetailedLogs"), count: flatLogs.length },
            { value: "top", label: t("repTopPerformers") },
          ]}
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : filteredSummaries.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title={t("noData")}
          subtitle={t("repNoMatch")}
        />
      ) : viewTab === "overview" ? (
        <div className="space-y-5">
          {/* KPI Grid including Total Shifts */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {[
              { label: t("repTotalShifts"), value: totals.totalShifts, color: "text-[var(--brand)] dark:text-[var(--link-dark)]" },
              { label: t("repPresentDays"), value: totals.present, color: "text-[#34c759]" },
              { label: t("repLateEvents"), value: totals.late, color: "text-[#ff9f0a]" },
              { label: t("repEarlyOuts"), value: totals.earlyOut, color: "text-[#ff3b30]" },
              { label: t("repAbsentDays"), value: totals.absent, color: "text-[#ff3b30]" },
              { label: t("leaveDays"), value: totals.leave, color: "text-[var(--link)]" },
              { label: t("otHours"), value: totals.otHours, color: "text-[#C6A033]" },
            ].map((kpi) => (
              <GlassCard key={kpi.label} padding="sm">
                <p className="text-xs text-[var(--text-secondary)]">{kpi.label}</p>
                <p className={`mt-1 text-2xl font-bold tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </p>
              </GlassCard>
            ))}
          </div>

          {/* Requests Overview Card */}
          <GlassCard padding="sm" className="grid gap-3 sm:grid-cols-6 text-center text-xs">
            <div>
              <p className="text-[var(--text-secondary)]">{t("leaveRequests")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--link)]">{requestOverview.leave}</p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">{t("overtimeRequests")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#C6A033]">{requestOverview.ot}</p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">{t("outOfOfficeShort")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-purple-600 dark:text-purple-400">{requestOverview.ooo}</p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">{t("approved")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#34c759]">{requestOverview.approved}</p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">{t("pending")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#ff9f0a]">{requestOverview.pending}</p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">{t("rejected")}</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#ff3b30]">{requestOverview.rejected}</p>
            </div>
          </GlassCard>

          {/* Donut + Daily Stacked Bar Charts */}
          <div className="grid gap-5 lg:grid-cols-2">
            <GlassCard className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  {t("repStatusDistribution")}
                </h2>
                <StatusBadge label={t("repOnTimePct", { pct: onTimePct })} tone="green" />
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <div className="relative h-32 w-32 shrink-0">
                  <svg className="h-32 w-32 -rotate-90" viewBox="0 0 110 110">
                    <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="currentColor" strokeWidth="14" className="text-black/8 dark:text-white/10" />
                    <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="#34c759" strokeWidth="14" strokeDasharray={`${segPresent} ${donutCirc}`} strokeDashoffset={0} />
                    <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="#ff9f0a" strokeWidth="14" strokeDasharray={`${segLate} ${donutCirc}`} strokeDashoffset={-segPresent} />
                    <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="#af52de" strokeWidth="14" strokeDasharray={`${segEarlyOut} ${donutCirc}`} strokeDashoffset={-(segPresent + segLate)} />
                    <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="var(--link)" strokeWidth="14" strokeDasharray={`${segLeave} ${donutCirc}`} strokeDashoffset={-(segPresent + segLate + segEarlyOut)} />
                    <circle cx="55" cy="55" r={donutRadius} fill="none" stroke="#ff3b30" strokeWidth="14" strokeDasharray={`${segAbsent} ${donutCirc}`} strokeDashoffset={-(segPresent + segLate + segEarlyOut + segLeave)} />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-bold tabular-nums text-[var(--text-primary)]">{onTimePct}%</span>
                    <span className="text-[10px] text-[var(--text-secondary)]">{t("onTime")}</span>
                  </div>
                </div>

                <div className="flex-1 space-y-2 text-xs">
                  {[
                    { label: t("repOnTimeShifts"), val: totals.onTimeShifts, dot: "bg-[#34c759]" },
                    { label: t("repLateCheckins"), val: totals.late, dot: "bg-[#ff9f0a]" },
                    { label: t("repEarlyDepartures"), val: totals.earlyOut, dot: "bg-[#af52de]" },
                    { label: t("repLeaveDays"), val: totals.leave, dot: "bg-[var(--link)]" },
                    { label: t("repAbsentDaysShort"), val: totals.absent, dot: "bg-[#ff3b30]" },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                        <span className={`h-2.5 w-2.5 rounded-full ${item.dot}`} />
                        {item.label}
                      </span>
                      <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                        {item.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </GlassCard>

            <GlassCard className="space-y-4">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {t("repDailyTrend", { count: trendBars.length })}
              </h2>
              <div className="flex h-36 items-end gap-2 pt-3">
                {trendBars.map((d) => {
                  const total = Math.max(d.onTime + d.late + d.leave + d.absent, 0);
                  const hOn = Math.round((d.onTime / maxDailyStack) * 100);
                  const hLate = Math.round((d.late / maxDailyStack) * 100);
                  const hLeave = Math.round((d.leave / maxDailyStack) * 100);
                  const hAbsent = Math.round((d.absent / maxDailyStack) * 100);
                  return (
                    <div
                      key={d.dateYmd}
                      title={`${d.dateYmd}: OnTime ${d.onTime}, Late ${d.late}, Leave ${d.leave}, Absent ${d.absent}`}
                      className="flex flex-1 flex-col items-center gap-1"
                    >
                      <div className="flex h-28 w-full max-w-6 flex-col-reverse overflow-hidden rounded-lg bg-[var(--bg-subtle)]">
                        {total > 0 && (
                          <>
                            <div className="bg-[#34c759]" style={{ height: `${hOn}%` }} />
                            <div className="bg-[#ff9f0a]" style={{ height: `${hLate}%` }} />
                            <div className="bg-[var(--link)]" style={{ height: `${hLeave}%` }} />
                            <div className="bg-[#ff3b30]" style={{ height: `${hAbsent}%` }} />
                          </>
                        )}
                      </div>
                      <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                        {d.dateLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          </div>
        </div>
      ) : viewTab === "summary" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t("employeeSummary")} ({filteredSummaries.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <AppleButton
                variant="secondary"
                size="sm"
                onClick={handleExportSummaryExcel}
                loading={exporting}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {t("summaryExcel")}
              </AppleButton>
              <AppleButton
                variant="gold"
                size="sm"
                onClick={handleExportSummaryPdf}
                loading={exporting}
              >
                <Download className="h-3.5 w-3.5" />
                {t("summaryPdf")}
              </AppleButton>
            </div>
          </div>

          <GlassCard padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b apple-hairline bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <th className="px-4 py-3 font-semibold">{t("employee")}</th>
                  <th className="px-3 py-3 font-semibold">{t("branches")}</th>
                  <th className="px-3 py-3 font-semibold">{t("repWorkDays")}</th>
                  <th className="px-3 py-3 font-semibold">{t("present")}</th>
                  <th className="px-3 py-3 font-semibold">{t("late")}</th>
                  <th className="px-3 py-3 font-semibold">{t("repEarlyIn")}</th>
                  <th className="px-3 py-3 font-semibold">{t("earlyOut")}</th>
                  <th className="px-3 py-3 font-semibold">{t("absent")}</th>
                  <th className="px-3 py-3 font-semibold">{t("leave")}</th>
                  <th className="px-3 py-3 font-semibold">{t("repOtOoo")}</th>
                  <th className="px-3 py-3 font-semibold">{t("repWorked")}</th>
                  <th className="px-4 py-3 font-semibold">{t("rating")}</th>
                </tr>
              </thead>
              <tbody className="divide-y apple-hairline tabular-nums">
                {filteredSummaries.map((s) => (
                  <tr key={s.employeeInCompanyId} className="hover:bg-[var(--bg-subtle)]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[var(--text-primary)]">{s.name}</p>
                      <p className="text-[10px] text-[var(--text-secondary)]">{s.departmentName}</p>
                    </td>
                    <td className="px-3 py-3 text-[var(--text-secondary)]">{s.branchName || "--"}</td>
                    <td className="px-3 py-3">{s.workingDays}</td>
                    <td className="px-3 py-3 text-[#34c759] font-semibold">
                      {s.presentDays} ({s.onTimeShiftCount}sh)
                    </td>
                    <td className="px-3 py-3 text-[#ff9f0a]">
                      {s.lateCount} ({s.lateMinutes}m)
                    </td>
                    <td className="px-3 py-3 text-[var(--link)]">
                      {s.earlyTimes} ({s.earlyMinutes}m)
                    </td>
                    <td className="px-3 py-3 text-[#ff3b30]">
                      {s.earlyOutCount} ({s.earlyOutMinutes}m)
                    </td>
                    <td className="px-3 py-3 text-[#ff3b30] font-semibold">{s.absentCount}</td>
                    <td className="px-3 py-3 text-[var(--link)]">{s.leaveCount}</td>
                    <td className="px-3 py-3">{s.otHours}h / {s.oooHours}h</td>
                    <td className="px-3 py-3 font-medium">
                      {s.totalWorkedHours}h
                      <span className="ml-1 text-[10px] text-[var(--text-secondary)]">
                        / {s.scheduledHours}h
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={`★ ${s.ratingStar.toFixed(1)} (${s.compliancePct}%)`}
                        tone={s.ratingStar >= 4 ? "green" : s.ratingStar >= 2.5 ? "gold" : "red"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
        </div>
      ) : viewTab === "requests" ? (
        <div className="space-y-4">
          <GlassCard padding="sm" className="grid gap-3 sm:grid-cols-2">
            <AppleSelect
              label={t("requestType")}
              value={reqTypeFilter}
              onChange={(e) => setReqTypeFilter(e.target.value)}
            >
              <option value="">{t("allTypes")}</option>
              <option value="leave">{t("leave")}</option>
              <option value="over_time">{t("overtime")}</option>
              <option value="out_of_office">{t("outOfOfficeShort")}</option>
            </AppleSelect>
            <AppleSelect
              label={t("status")}
              value={reqStatusFilter}
              onChange={(e) => setReqStatusFilter(e.target.value)}
            >
              <option value="">{t("allStatuses")}</option>
              <option value="approved">{t("approved")}</option>
              <option value="pending">{t("pending")}</option>
              <option value="rejected">{t("rejected")}</option>
            </AppleSelect>
          </GlassCard>

          {filteredRequests.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-6 w-6" />}
              title={t("noData")}
              subtitle={t("repNoRequests")}
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredRequests.map((req) => {
                const emp = req.employeeInCompanyId ? empMap[req.employeeInCompanyId] : undefined;
                return (
                  <Link key={req.id} href={`/requests/${req.id}`}>
                    <GlassCard interactive className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[var(--text-primary)]">
                            {emp?.profile?.name ?? t("employee")}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                            {formatDateDisplay(req.startDate, lang)} →{" "}
                            {formatDateDisplay(req.endDate ?? req.startDate, lang)}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <StatusBadge label={formatRequestTypeLabel(req.type)} tone="blue" />
                          <StatusBadge label={req.status} />
                        </div>
                      </div>
                      <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {req.employeeReason || t("noReasonProvided")}
                      </p>
                    </GlassCard>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : viewTab === "details" ? (
        <GlassCard padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b apple-hairline bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <th className="px-4 py-3 font-semibold">{t("date")}</th>
                  <th className="px-4 py-3 font-semibold">{t("employee")}</th>
                  <th className="px-4 py-3 font-semibold">{t("branches")}</th>
                  <th className="px-4 py-3 font-semibold">{t("checkIn")}</th>
                  <th className="px-4 py-3 font-semibold">{t("checkOut")}</th>
                  <th className="px-4 py-3 font-semibold">{t("repWorkedHours")}</th>
                  <th className="px-4 py-3 font-semibold">{t("remark")}</th>
                </tr>
              </thead>
              <tbody className="divide-y apple-hairline tabular-nums">
                {flatLogs.map((log, i) => (
                  <tr key={`${log.dateYmd}-${log.empName}-${i}`}>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{log.dateYmd}</td>
                    <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                      {log.empName}
                    </td>
                    <td className="px-4 py-3">{log.branchName}</td>
                    <td className="px-4 py-3">
                      {log.shiftCells.map((c) => c.checkInText).join(" | ")}{" "}
                      <StatusBadge label={log.statusIn} />
                    </td>
                    <td className="px-4 py-3">
                      {log.shiftCells.map((c) => c.checkOutText).join(" | ")}{" "}
                      {log.statusOut !== "--" && <StatusBadge label={log.statusOut} />}
                    </td>
                    <td className="px-4 py-3">{log.workedHours}h</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] max-w-xs truncate">
                      {log.remark || "--"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {topPerformers.map((s, idx) => (
            <GlassCard
              key={s.employeeInCompanyId}
              className="flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#C6A033]/15 font-bold text-[#9c7813] dark:text-[#f5d061]">
                  {idx < 3 ? <Award className="h-5 w-5" /> : `#${idx + 1}`}
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">{s.name}</p>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {t("repTopLine", { present: s.presentDays, working: s.workingDays, late: s.lateCount, absent: s.absentCount })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-[#C6A033]/15 px-3 py-1 text-xs font-bold text-[#9c7813] dark:text-[#f5d061] tabular-nums">
                <Star className="h-3.5 w-3.5 fill-current" />
                {s.ratingStar.toFixed(1)} · {s.compliancePct}%
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <ShareSheetModal
        open={Boolean(shareData)}
        onClose={() => setShareData(null)}
        data={shareData}
      />
    </div>
  );
}
