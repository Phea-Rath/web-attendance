"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  Building2,
  Calendar,
  Clock,
  Crown,
  FileText,
  GitBranch,
  Layers,
  Megaphone,
  RefreshCw,
  UserX,
  Users,
  WifiOff,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { fetchAttendancesByCompanyDateRange } from "@/lib/firebase/repositories/attendance";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchRequestsForEmployees } from "@/lib/firebase/repositories/request";
import { fetchNewsByCompany } from "@/lib/firebase/repositories/news";
import {
  fetchDailySchedulesForCompany,
  fetchScheduleOverrides,
  fetchShiftsForDailies,
} from "@/lib/firebase/repositories/schedule";
import { fetchHolidays } from "@/lib/firebase/repositories/org";
import {
  formatTimeDisplay,
  isSameDay,
  toYmd,
} from "@/lib/utils/time";
import { effectiveDayShifts, indexScheduleOverrides } from "@/lib/domain/reports";
import { holidayCoversDate, isHolidayType, type Attendance, type Holiday, type RequestItem } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AppleButton } from "@/components/ui/AppleButton";
import { TopEmployeesModal } from "@/components/features/TopEmployeesModal";

const WEEK_DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const WEEK_LABELS_EN = ["M", "T", "W", "T", "F", "S", "S"];
const WEEK_LABELS_KM = ["ច", "អ", "ព", "ព្រ", "សុ", "ស", "អា"];

function RingProgress({
  value,
  total,
  color,
  label,
  sublabel,
}: {
  value: number;
  total: number;
  color: string;
  label: string;
  sublabel: string;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (pct / 100) * c;

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-20 w-20 shrink-0">
        <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
          <circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="7"
            className="text-black/8 dark:text-white/10"
          />
          <circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
            {value}
          </span>
          <span className="text-[10px] text-[var(--text-secondary)] tabular-nums">
            {pct}%
          </span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
        <p className="text-xs text-[var(--text-secondary)] tabular-nums">{sublabel}</p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { profile, user } = useAuth();
  const {
    activeCompany,
    activePlanName,
    daysRemaining,
    isExpired,
    pendingCounts,
    branches,
  } = useCompany();
  const { t, lang } = useI18n();

  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [weekAttendances, setWeekAttendances] = useState<Attendance[]>([]);
  const [scheduledTodayIds, setScheduledTodayIds] = useState<Set<string>>(new Set());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [newsCount, setNewsCount] = useState(0);
  const [isTodayHoliday, setIsTodayHoliday] = useState(false);
  const [topModalOpen, setTopModalOpen] = useState(false);

  const loadData = async () => {
    const companyId = activeCompany?.id;
    if (!companyId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const now = new Date();
      const dayOfWeek = (now.getDay() + 6) % 7; // 0=Mon..6=Sun
      const monday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - dayOfWeek,
        0,
        0,
        0,
      );
      const sundayEnd = new Date(
        monday.getFullYear(),
        monday.getMonth(),
        monday.getDate() + 6,
        23,
        59,
        59,
      );

      const [emps, atts, dailies, holidayList, newsList] = await Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchAttendancesByCompanyDateRange(companyId, monday, sundayEnd),
        fetchDailySchedulesForCompany(companyId),
        fetchHolidays(companyId),
        fetchNewsByCompany(companyId),
      ]);

      const todayName = WEEK_DAY_NAMES[dayOfWeek].toLowerCase();
      const todayDailies = dailies.filter(
        (d) => d.dayName?.toLowerCase() === todayName,
      );
      const todayYmd = toYmd(now);
      const [todayShifts, empReqs, overrides] = await Promise.all([
        todayDailies.length > 0
          ? fetchShiftsForDailies(todayDailies.map((d) => d.id))
          : Promise.resolve([]),
        fetchRequestsForEmployees(emps.map((e) => e.employee.id)),
        // Swaps are a refinement: if they cannot load, fall back to the weekly schedule.
        fetchScheduleOverrides(companyId, todayYmd, todayYmd).catch((err) => {
          console.error("Dashboard overrides load error:", err);
          return [];
        }),
      ]);
      // Apply approved shift swaps (same rule as the reports): an employee
      // who gave their shift away is not scheduled; one who took it over is.
      const overridesByKey = indexScheduleOverrides(overrides);
      const shiftById = Object.fromEntries(todayShifts.map((s) => [s.id, s]));
      const shiftsByDaily: Record<string, typeof todayShifts> = {};
      todayShifts.forEach((s) => {
        if (s.dailyId) (shiftsByDaily[s.dailyId] ??= []).push(s);
      });
      const dailiesByEmp: Record<string, string[]> = {};
      todayDailies.forEach((d) => {
        if (d.employeeInCompanyId)
          (dailiesByEmp[d.employeeInCompanyId] ??= []).push(d.id);
      });
      const scheduledSet = new Set<string>();
      const candidateIds = new Set<string>([
        ...Object.keys(dailiesByEmp),
        ...overrides.map((o) => o.employeeInCompanyId),
      ]);
      candidateIds.forEach((eid) => {
        const base = (dailiesByEmp[eid] ?? []).flatMap((id) => shiftsByDaily[id] ?? []);
        if (effectiveDayShifts(base, overridesByKey[`${eid}_${todayYmd}`], shiftById).length > 0) {
          scheduledSet.add(eid);
        }
      });

      const holidayToday = holidayList.some(
        (h) => isHolidayType(h) && holidayCoversDate(h, now),
      );

      setEmployees(emps);
      setWeekAttendances(atts);
      setScheduledTodayIds(scheduledSet);
      setHolidays(holidayList);
      setRequests(empReqs);
      setNewsCount(newsList.length);
      setIsTodayHoliday(holidayToday);
    } catch (err) {
      console.error("Dashboard load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id]);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return t("goodMorning");
    if (h < 18) return t("goodAfternoon");
    return t("goodEvening");
  }, [t]);

  const adminName =
    profile?.name ?? user?.displayName ?? user?.email?.split("@")[0] ?? t("admin");

  const employeeById = useMemo(
    () => Object.fromEntries(employees.map((e) => [e.employee.id, e])),
    [employees],
  );

  const today = useMemo(() => new Date(), []);

  const todayAttendances = useMemo(
    () =>
      weekAttendances.filter((a) => isSameDay(a.timeIn ?? a.createdAt, today)),
    [weekAttendances, today],
  );

  const presentEmployeeIds = useMemo(
    () =>
      new Set(
        todayAttendances
          .map((a) => a.employeeInCompanyId)
          .filter(Boolean) as string[],
      ),
    [todayAttendances],
  );

  const lateEmployeeIds = useMemo(
    () =>
      new Set(
        todayAttendances
          .filter((a) => a.statusIn?.toLowerCase() === "late")
          .map((a) => a.employeeInCompanyId)
          .filter(Boolean) as string[],
      ),
    [todayAttendances],
  );

  const absentCount = useMemo(() => {
    if (isTodayHoliday) return 0;
    let count = 0;
    scheduledTodayIds.forEach((empId) => {
      if (!presentEmployeeIds.has(empId)) count++;
    });
    return count;
  }, [isTodayHoliday, scheduledTodayIds, presentEmployeeIds]);

  const offlineTodayCount = useMemo(
    () => todayAttendances.filter((a) => a.isOffline).length,
    [todayAttendances],
  );

  const totalActiveStaff = employees.filter((e) => e.employee.isActive).length;

  const todayRequestsCount = useMemo(() => {
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);
    return requests.filter((r) => {
      if (r.createdAt && isSameDay(r.createdAt, today)) return true;
      if (r.startDate) {
        const end = r.endDate ?? r.startDate;
        return end.getTime() >= todayStart.getTime() && r.startDate.getTime() <= todayEnd.getTime();
      }
      return false;
    }).length;
  }, [requests, today]);

  const weeklyDots = useMemo(() => {
    const now = new Date();
    const dayOfWeek = (now.getDay() + 6) % 7;
    const monday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - dayOfWeek,
    );
    return (lang === "km" ? WEEK_LABELS_KM : WEEK_LABELS_EN).map((letter, idx) => {
      const date = new Date(
        monday.getFullYear(),
        monday.getMonth(),
        monday.getDate() + idx,
      );
      const dayAtts = weekAttendances.filter((a) =>
        isSameDay(a.timeIn ?? a.createdAt, date),
      );
      const uniqueStaff = new Set(
        dayAtts.map((a) => a.employeeInCompanyId).filter(Boolean),
      ).size;
      const ratio = totalActiveStaff > 0 ? uniqueStaff / totalActiveStaff : 0;
      const isHoliday = holidays.some(
        (h) => isHolidayType(h) && holidayCoversDate(h, date),
      );
      const isFuture = date > now && !isSameDay(date, now);
      const isTodayDot = isSameDay(date, now);

      let tierClass = "bg-[var(--bg-subtle)] text-[var(--text-secondary)]";
      if (isFuture) {
        tierClass = "border border-dashed apple-hairline text-[var(--text-secondary)]/60";
      } else if (isHoliday) {
        tierClass = "bg-[#C6A033]/20 text-[#9c7813] dark:text-[#f5d061]";
      } else if (ratio >= 0.85) {
        tierClass = "bg-[#34c759]/25 text-[#147a2e] dark:text-[#6ee787]";
      } else if (ratio >= 0.5) {
        tierClass = "bg-[var(--link)]/20 text-[#005bb5] dark:text-[#66b2ff]";
      } else if (ratio >= 0.25) {
        tierClass = "bg-[#ff9f0a]/20 text-[#b86700] dark:text-[#ffb340]";
      } else if (uniqueStaff > 0) {
        tierClass = "bg-[#ff3b30]/15 text-[#c62218] dark:text-[#ff6961]";
      }

      return {
        letter,
        dayNum: date.getDate(),
        count: uniqueStaff,
        pct: Math.round(ratio * 100),
        tierClass,
        isTodayDot,
      };
    });
  }, [weekAttendances, totalActiveStaff, holidays, lang]);

  const combinedPendingCount =
    pendingCounts.requests +
    pendingCounts.attendanceReasons +
    pendingCounts.joins +
    pendingCounts.shiftSwaps;

  const quickActions = [
    {
      label: t("employees"),
      href: "/employees",
      icon: Users,
      sub: t("dashActiveCount", { count: totalActiveStaff }),
      badge: pendingCounts.joins,
      color: "bg-[var(--link)]/12 text-[var(--link)]",
    },
    {
      label: t("requests"),
      href: "/requests",
      icon: FileText,
      sub: t("dashReqReasons", { req: pendingCounts.requests, reasons: pendingCounts.attendanceReasons }),
      badge: combinedPendingCount,
      color: "bg-[#ff9f0a]/12 text-[#ff9f0a]",
    },
    {
      label: t("absents"),
      href: "/absents",
      icon: UserX,
      sub: t("dashTodayCount", { count: absentCount }),
      badge: 0,
      color: "bg-[#ff3b30]/12 text-[#ff3b30]",
    },
    {
      label: t("news"),
      href: "/news",
      icon: Megaphone,
      sub: t("dashPostsCount", { count: newsCount }),
      badge: 0,
      color: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
    },
    {
      label: t("schedules"),
      href: "/schedules",
      icon: Clock,
      sub: pendingCounts.shiftSwaps > 0 ? t("dashSwapReqCount", { count: pendingCounts.shiftSwaps }) : t("dashShiftsSlots"),
      badge: pendingCounts.shiftSwaps,
      color: "bg-[#34c759]/12 text-[#34c759]",
    },
    {
      label: t("groups"),
      href: "/groups",
      icon: Layers,
      sub: t("dashEventsOt"),
      badge: 0,
      color: "bg-purple-500/12 text-purple-600 dark:text-purple-400",
    },
    {
      label: t("holidays"),
      href: "/holidays",
      icon: Calendar,
      sub: t("dashCompanyCalendar"),
      badge: 0,
      color: "bg-[#ff3b30]/12 text-[#ff3b30]",
    },
    {
      label: t("branches"),
      href: "/branches",
      icon: GitBranch,
      sub: t("dashLocationsCount", { count: branches.length }),
      badge: 0,
      color: "bg-[#C6A033]/15 text-[#C6A033]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            {activeCompany?.name ?? t("company")}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {greeting}, {adminName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => setTopModalOpen(true)}
          >
            <Award className="h-3.5 w-3.5 text-[#C6A033]" />
            {t("topEmployees")}
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={loadData}
            loading={loading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("refresh")}
          </AppleButton>

          <Link href="/plan-subscription">
            <div className="glass-panel flex items-center gap-2.5 rounded-2xl px-3.5 py-2 hover:shadow-md transition-all">
              <Crown className="h-4 w-4 text-[#C6A033]" />
              <div className="text-left">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  {activePlanName}
                </p>
                <p className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                  {isExpired ? t("subscriptionExpired") : `${daysRemaining} ${t("daysLeft")}`}
                </p>
              </div>
            </div>
          </Link>
        </div>
      </div>

      {/* Offline Scan Sync Pill */}
      {offlineTodayCount > 0 && (
        <div className="glass-panel flex items-center justify-between rounded-2xl px-4 py-2.5 text-xs">
          <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <WifiOff className="h-4 w-4 text-[#ff9f0a]" />
            {t("todaysOfflineScans", { count: offlineTodayCount })}
          </span>
          <Link href="/attendances" className="font-semibold text-[var(--link)] hover:underline">
            {t("viewAll")}
          </Link>
        </div>
      )}

      {/* Top Row: Weekly Dots + Today Rings */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Weekly Status Dots */}
        <GlassCard className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {t("weeklyEmployeeStatus")}
            </p>
            <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
              {t("dashWeekSnapshot")}
            </p>
          </div>

          <div className="my-5 grid grid-cols-7 gap-2 text-center">
            {weeklyDots.map((d) => (
              <div key={d.letter + d.dayNum} className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                  {d.letter}
                </span>
                <div
                  title={t("dashDotTitle", { count: d.count, total: totalActiveStaff, pct: d.pct })}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-all ${d.tierClass} ${d.isTodayDot ? "ring-2 ring-[var(--brand)] dark:ring-[var(--brand-fill-dark)]" : ""}`}
                >
                  {d.dayNum}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t apple-hairline pt-3 text-xs text-[var(--text-secondary)]">
            <span>{totalActiveStaff} {t("totalStaff")}</span>
            <Link href="/reports" className="font-semibold text-[var(--link)] hover:underline">
              {t("reports")} →
            </Link>
          </div>
        </GlassCard>

        {/* Today's 3 Rings */}
        <GlassCard className="lg:col-span-7 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {t("workforceAttendance")}
              </p>
              <p className="mt-0.5 text-sm font-medium text-[var(--text-primary)]">
                {isTodayHoliday ? t("dashHolidayToday") : t("dashLiveCheckIn")}
              </p>
            </div>
            <Link
              href="/attendances"
              className="text-xs font-semibold text-[var(--link)] hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <RingProgress
              value={presentEmployeeIds.size}
              total={Math.max(totalActiveStaff, scheduledTodayIds.size, 1)}
              color="#34c759"
              label={t("presentToday")}
              sublabel={t("dashStaffOfTotal", { total: totalActiveStaff })}
            />
            <RingProgress
              value={lateEmployeeIds.size}
              total={Math.max(presentEmployeeIds.size, 1)}
              color="#ff9f0a"
              label={t("lateEntry")}
              sublabel={t("dashLateArrivals")}
            />
            <RingProgress
              value={absentCount}
              total={Math.max(scheduledTodayIds.size, 1)}
              color="#ff3b30"
              label={t("onAbsent")}
              sublabel={t("dashScheduledCount", { count: scheduledTodayIds.size })}
            />
            <RingProgress
              value={todayRequestsCount}
              total={Math.max(totalActiveStaff, 1)}
              color="var(--link)"
              label={t("dashTodayRequests")}
              sublabel={t("dashPendingCount", { count: pendingCounts.requests })}
            />
          </div>
        </GlassCard>
      </div>

      {/* Attention Required Cards */}
      {(pendingCounts.joins > 0 ||
        pendingCounts.requests > 0 ||
        pendingCounts.attendanceReasons > 0 ||
        pendingCounts.shiftSwaps > 0) && (
        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              {t("attentionRequired")}
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Link
              href="/employees?tab=joins"
              className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3.5 hover:bg-black/[0.06] dark:hover:bg-white/10"
            >
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">{t("dashJoinApprovals")}</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {pendingCounts.joins}
                </p>
              </div>
              <StatusBadge label={t("review")} tone="orange" />
            </Link>

            {(
              [
                { type: "leave", label: t("leaveRequests"), tone: "blue" },
                { type: "over_time", label: t("overtimeRequests"), tone: "gold" },
                { type: "out_of_office", label: t("outOfOfficeShort"), tone: "navy" },
              ] as const
            ).map(({ type, label, tone }) => (
              <Link
                key={type}
                href={`/requests?type=${type}`}
                className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3.5 hover:bg-black/[0.06] dark:hover:bg-white/10"
              >
                <div>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    {label}
                  </p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {pendingCounts.requestsByType[type]}
                  </p>
                </div>
                <StatusBadge label={t("review")} tone={tone} />
              </Link>
            ))}

            <Link
              href="/missing-attendances"
              className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3.5 hover:bg-black/[0.06] dark:hover:bg-white/10"
            >
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {t("reasons")}
                </p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {pendingCounts.attendanceReasons}
                </p>
              </div>
              <StatusBadge label={t("review")} tone="red" />
            </Link>

            <Link
              href="/shift-swaps"
              className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3.5 hover:bg-black/[0.06] dark:hover:bg-white/10"
            >
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  {t("shiftSwaps")}
                </p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {pendingCounts.shiftSwaps}
                </p>
              </div>
              <StatusBadge label={t("review")} tone="gold" />
            </Link>
          </div>
        </GlassCard>
      )}

      {/* Quick Actions 8-Tile Grid */}
      <div>
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-secondary)]">
          {t("dashQuickActions")}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <Link key={qa.href} href={qa.href}>
                <GlassCard
                  interactive
                  padding="sm"
                  className="relative flex h-full flex-col justify-between gap-3"
                >
                  {qa.badge > 0 && (
                    <span className="absolute right-3 top-3 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ff3b30] px-1.5 text-[10px] font-bold text-white tabular-nums">
                      {qa.badge > 99 ? "99+" : qa.badge}
                    </span>
                  )}
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-2xl ${qa.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {qa.label}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{qa.sub}</p>
                  </div>
                </GlassCard>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Recent Activity Stream */}
      <GlassCard>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {t("recentActivity")}
          </h2>
          <Link
            href="/attendances"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--link)] hover:underline"
          >
            {t("viewAll")}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {todayAttendances.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-[var(--text-secondary)]">
            <Building2 className="mb-2 h-8 w-8 opacity-40" />
            <p>{t("noActivityToday")}</p>
          </div>
        ) : (
          <div className="divide-y apple-hairline">
            {todayAttendances.slice(0, 8).map((att) => {
              const info = att.employeeInCompanyId
                ? employeeById[att.employeeInCompanyId]
                : undefined;
              const branch = branches.find((b) => b.id === att.branchId);
              return (
                <Link
                  key={att.id}
                  href={`/attendances/${att.id}`}
                  className="flex items-center justify-between gap-3 py-3 hover:bg-[var(--bg-subtle)] -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {info?.profile?.name ?? t("employee")}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {branch?.name ?? activeCompany?.name ?? ""}
                      {att.isOffline ? ` · ${t("offlineSync")}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right text-xs tabular-nums">
                      <p className="font-medium text-[var(--text-primary)]">
                        {t("inTime", { time: formatTimeDisplay(att.timeIn) })}
                      </p>
                      {att.timeOut && (
                        <p className="text-[var(--text-secondary)]">
                          {t("outTime", { time: formatTimeDisplay(att.timeOut) })}
                        </p>
                      )}
                    </div>
                    <StatusBadge label={att.statusIn ?? "present"} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </GlassCard>

      <TopEmployeesModal
        open={topModalOpen}
        onClose={() => setTopModalOpen(false)}
      />
    </div>
  );
}
