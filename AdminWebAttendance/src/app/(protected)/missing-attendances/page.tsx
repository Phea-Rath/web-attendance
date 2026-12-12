"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Clock,
  LogIn,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchAttendanceRequestsByCompany,
  fetchAttendancesByIds,
  processAttendanceRequestCF,
} from "@/lib/firebase/repositories/attendance";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import {
  fetchDailySchedulesForCompany,
  fetchScheduleOverrides,
  fetchShiftsByIds,
  fetchShiftsForDailies,
  fetchTimeSchedules,
} from "@/lib/firebase/repositories/schedule";
import {
  computeCheckInVariance,
  computeCheckOutVariance,
  resolveAttendanceReasons,
  resolveAttendanceTimeSchedule,
  type CheckTimingVariance,
} from "@/lib/domain/reasons";
import { indexScheduleOverrides } from "@/lib/domain/reports";
import { ApiRejectedError } from "@/lib/api/client";
import {
  formatDateDisplay,
  formatDateTimeDisplay,
  formatTimeDisplay,
  toYmd,
} from "@/lib/utils/time";
import type {
  Attendance,
  AttendanceRequest,
  DailySchedule,
  ScheduleOverride,
  Shift,
  TimeSchedule,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge, type BadgeTone } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

function varianceBadgeProps(
  variance: CheckTimingVariance | null,
  t: (key: string, params?: Record<string, string | number>) => string,
): { label: string; tone: BadgeTone } | null {
  if (!variance) return null;
  switch (variance.kind) {
    case "late":
      return { label: t("lateByMin", { min: variance.minutes }), tone: "orange" };
    case "earlyIn":
      return { label: t("earlyByMin", { min: variance.minutes }), tone: "blue" };
    case "earlyOut":
      return {
        label: t("earlyLeaveByMin", { min: variance.minutes }),
        tone: "red",
      };
    case "overtime":
      return {
        label: t("overtimeMin", { min: variance.minutes }),
        tone: "blue",
      };
    case "onTime":
      return { label: t("onTime"), tone: "green" };
  }
}

function TimingCard({
  kind,
  time,
  variance,
  fallbackStatus,
  t,
}: {
  kind: "in" | "out";
  time?: Date | null;
  variance: CheckTimingVariance | null;
  fallbackStatus?: string | null;
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  const badge = varianceBadgeProps(variance, t);
  const Icon = kind === "in" ? LogIn : LogOut;
  const label = kind === "in" ? t("checkIn") : t("checkOut");
  const iconColor = kind === "in" ? "text-[#34c759]" : "text-[#ff3b30]";

  return (
    <div className="rounded-xl border border-white/60 bg-white/50 p-3 backdrop-blur-md dark:border-white/10 dark:bg-white/[0.04] space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
        <Icon className={`h-3.5 w-3.5 ${iconColor}`} />
        <span>{label}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
          {time ? formatTimeDisplay(time) : "--:--"}
        </p>
        {badge ? (
          <StatusBadge label={badge.label} tone={badge.tone} />
        ) : (
          fallbackStatus && <StatusBadge label={fallbackStatus} />
        )}
      </div>
    </div>
  );
}

export default function ReasonsPage() {
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<AttendanceRequest[]>([]);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [attendanceMap, setAttendanceMap] = useState<Record<string, Attendance>>({});
  const [timeSchedules, setTimeSchedules] = useState<TimeSchedule[]>([]);
  const [dailySchedules, setDailySchedules] = useState<DailySchedule[]>([]);
  const [shiftMap, setShiftMap] = useState<Record<string, Shift>>({});
  const [overrides, setOverrides] = useState<ScheduleOverride[]>([]);

  const [tab, setTab] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [search, setSearch] = useState("");
  const [checkTypeFilter, setCheckTypeFilter] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [decisionTarget, setDecisionTarget] = useState<{
    req: AttendanceRequest;
    decision: "approved" | "rejected";
  } | null>(null);
  const [adminFeedback, setAdminFeedback] = useState("");

  const load = async () => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    setLoading(true);
    try {
      const [reqs, emps, slots, dailies] = await Promise.all([
        fetchAttendanceRequestsByCompany(companyId),
        fetchEmployeesWithProfiles(companyId),
        fetchTimeSchedules(),
        fetchDailySchedulesForCompany(companyId),
      ]);

      const attendanceIds = reqs
        .map((r) => r.attendanceId ?? "")
        .filter(Boolean);
      const [attsById, dailyShifts] = await Promise.all([
        fetchAttendancesByIds(attendanceIds),
        fetchShiftsForDailies(dailies.map((d) => d.id)),
      ]);

      // Approved shift swaps on the days of these attendances (a failure just
      // falls back to the weekly schedule).
      const attDays = Object.values(attsById)
        .map((a) => a.timeIn ?? a.timeOut ?? a.createdAt)
        .filter((d): d is Date => Boolean(d))
        .map((d) => toYmd(d))
        .sort();
      const dayOverrides =
        attDays.length > 0
          ? await fetchScheduleOverrides(
              companyId,
              attDays[0],
              attDays[attDays.length - 1],
            ).catch(() => [] as ScheduleOverride[])
          : [];

      const missingShiftIds = [
        ...Object.values(attsById).map((a) => a.shiftId ?? ""),
        ...dayOverrides.flatMap((o) => o.add.map((a) => a.shiftId)),
      ].filter((sid) => sid && !dailyShifts.some((s) => s.id === sid));
      const extraShifts = await fetchShiftsByIds(missingShiftIds);

      const mergedShiftMap: Record<string, Shift> = { ...extraShifts };
      dailyShifts.forEach((s) => {
        mergedShiftMap[s.id] = s;
      });

      setItems(reqs);
      setEmployees(emps);
      setAttendanceMap(attsById);
      setTimeSchedules(slots);
      setDailySchedules(dailies);
      setShiftMap(mergedShiftMap);
      setOverrides(dayOverrides);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id]);

  const employeeMap = useMemo(
    () => Object.fromEntries(employees.map((e) => [e.employee.id, e])),
    [employees],
  );
  const timeMap = useMemo(
    () => Object.fromEntries(timeSchedules.map((s) => [s.id, s])),
    [timeSchedules],
  );
  const overridesByKey = useMemo(() => indexScheduleOverrides(overrides), [overrides]);
  const shiftsByDaily = useMemo(() => {
    const grouped: Record<string, Shift[]> = {};
    Object.values(shiftMap).forEach((s) => {
      if (!s.dailyId) return;
      (grouped[s.dailyId] ??= []).push(s);
    });
    return grouped;
  }, [shiftMap]);

  const counts = useMemo(
    () => ({
      pending: items.filter((i) => (i.status ?? "pending") === "pending").length,
      approved: items.filter((i) => i.status === "approved").length,
      rejected: items.filter((i) => i.status === "rejected").length,
      all: items.length,
    }),
    [items],
  );

  const groupedByDate = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((req) => {
      if (tab !== "all" && (req.status ?? "pending") !== tab) return false;
      const reqCheckType = req.checkType?.trim().toLowerCase() ?? "";
      if (checkTypeFilter && reqCheckType !== checkTypeFilter) return false;

      if (q) {
        const att = req.attendanceId ? attendanceMap[req.attendanceId] : undefined;
        const eicId = att?.employeeInCompanyId ?? req.employeeInCompanyId;
        const emp = eicId ? employeeMap[eicId] : undefined;
        const name = emp?.profile?.name?.toLowerCase() ?? "";
        const staffId = emp?.employee.staffId?.toLowerCase() ?? "";
        const reasonIn = att?.reasonIn?.toLowerCase() ?? "";
        const reasonOut = att?.reasonOut?.toLowerCase() ?? "";
        const feedback = req.feedback?.toLowerCase() ?? "";
        if (
          !name.includes(q) &&
          !staffId.includes(q) &&
          !reasonIn.includes(q) &&
          !reasonOut.includes(q) &&
          !feedback.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    const withDate = filtered
      .map((req) => {
        const att = req.attendanceId ? attendanceMap[req.attendanceId] : undefined;
        const refDate = att?.timeIn ?? att?.createdAt ?? req.createdAt ?? null;
        return { req, att, refDate };
      })
      .sort((a, b) => (b.refDate?.getTime() ?? 0) - (a.refDate?.getTime() ?? 0));

    const groups: Array<{
      dateLabel: string;
      items: Array<{ req: AttendanceRequest; att?: Attendance }>;
    }> = [];
    for (const entry of withDate) {
      const dateLabel = entry.refDate
        ? formatDateDisplay(entry.refDate, lang)
        : t("unknownDate");
      const last = groups[groups.length - 1];
      if (!last || last.dateLabel !== dateLabel) {
        groups.push({
          dateLabel,
          items: [{ req: entry.req, att: entry.att }],
        });
      } else {
        last.items.push({ req: entry.req, att: entry.att });
      }
    }
    return groups;
  }, [items, tab, checkTypeFilter, search, attendanceMap, employeeMap, lang, t]);

  const openDecisionModal = (
    req: AttendanceRequest,
    decision: "approved" | "rejected",
  ) => {
    setAdminFeedback(req.feedback ?? "");
    setDecisionTarget({ req, decision });
  };

  const handleConfirmDecision = async () => {
    if (!decisionTarget) return;
    const { req, decision } = decisionTarget;
    setBusyId(req.id);
    try {
      await processAttendanceRequestCF({
        requestId: req.id,
        status: decision,
        attendanceId: req.attendanceId,
        checkType: req.checkType,
        feedback: adminFeedback.trim() || undefined,
        lang,
      });
      toast.success(
        decision === "approved"
          ? t("attReasonApproved")
          : t("attReasonRejected"),
      );
      setDecisionTarget(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof ApiRejectedError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("reasons")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("attendanceReasonsDesc")}
          </p>
        </div>
        <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          {t("refresh")}
        </AppleButton>
      </div>

      {/* Frosted Filter & Status Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: "pending", label: t("pending"), count: counts.pending },
            { value: "approved", label: t("approved"), count: counts.approved },
            { value: "rejected", label: t("rejected"), count: counts.rejected },
            { value: "all", label: t("all"), count: counts.all },
          ]}
        />
      </div>

      <GlassCard padding="sm" className="grid gap-3 md:grid-cols-12 items-end">
        <div className="md:col-span-8">
          <AppleInput
            label={t("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchEmpStaffReason")}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className="md:col-span-4">
          <AppleSelect
            label={t("type")}
            value={checkTypeFilter}
            onChange={(e) => setCheckTypeFilter(e.target.value)}
          >
            <option value="">{t("allTypes")}</option>
            <option value="in">{t("checkIn")}</option>
            <option value="out">{t("checkOut")}</option>
          </AppleSelect>
        </div>
      </GlassCard>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : groupedByDate.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" />}
          title={t("noData")}
          subtitle={t("noReasonRequests")}
        />
      ) : (
        <div className="space-y-6">
          {groupedByDate.map((group) => (
            <section key={group.dateLabel} className="space-y-3">
              <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {group.dateLabel}
              </h2>

              <div className="grid gap-4 lg:grid-cols-2">
                {group.items.map(({ req, att }) => {
                  const eicId = att?.employeeInCompanyId ?? req.employeeInCompanyId;
                  const emp = eicId ? employeeMap[eicId] : undefined;
                  const empName = emp?.profile?.name ?? t("employee");
                  const currentStatus = (req.status ?? "pending").toLowerCase();
                  const checkType = req.checkType?.trim().toLowerCase();

                  const timeSchedule = resolveAttendanceTimeSchedule({
                    attendance: att,
                    timeMap,
                    shiftMap,
                    dailySchedules,
                    shiftsByDaily,
                    overridesByKey,
                  });

                  const checkInVariance = computeCheckInVariance(
                    att?.timeIn,
                    timeSchedule?.startTime,
                  );
                  const checkOutVariance = computeCheckOutVariance(
                    att?.timeOut,
                    timeSchedule?.endTime,
                  );

                  const reasons = resolveAttendanceReasons(req, att);

                  return (
                    <GlassCard
                      key={req.id}
                      className="flex h-full flex-col justify-between gap-4"
                    >
                      <div className="space-y-3.5">
                        {/* Header Row */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <ProfileAvatar
                              src={emp?.profile?.profileUrl}
                              name={empName}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {eicId ? (
                                  <Link
                                    href={`/employees/${eicId}`}
                                    className="truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[#007aff] dark:hover:text-[#0a84ff]"
                                  >
                                    {empName}
                                  </Link>
                                ) : (
                                  <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                    {empName}
                                  </span>
                                )}
                                {emp?.employee.staffId && (
                                  <span className="text-xs font-mono text-[var(--text-secondary)]">
                                    #{emp.employee.staffId}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                                {formatDateTimeDisplay(req.createdAt, lang)}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                            {checkType && (
                              <StatusBadge
                                label={checkType === "in" ? t("checkIn") : t("checkOut")}
                                tone="navy"
                              />
                            )}
                            <StatusBadge label={req.status ?? "pending"} />
                          </div>
                        </div>

                        {/* Shift Schedule & Timing Block */}
                        {(timeSchedule || att) && (
                          <div className="space-y-2.5">
                            {timeSchedule && (
                              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6A033]/20 bg-[#C6A033]/10 px-3 py-1 text-xs font-medium text-[var(--text-primary)] backdrop-blur-sm">
                                <Clock className="h-3.5 w-3.5 text-[#C6A033]" />
                                <span className="tabular-nums">
                                  {t("shiftScheduleLabel", {
                                    start: timeSchedule.startTime ?? "--:--",
                                    end: timeSchedule.endTime ?? "--:--",
                                  })}
                                </span>
                              </div>
                            )}

                            {att && (
                              <div
                                className={`grid gap-2.5 ${
                                  checkType === "in" || checkType === "out"
                                    ? "grid-cols-1"
                                    : "sm:grid-cols-2"
                                }`}
                              >
                                {checkType !== "out" && (
                                  <TimingCard
                                    kind="in"
                                    time={att.timeIn}
                                    variance={checkInVariance}
                                    fallbackStatus={att.statusIn}
                                    t={t}
                                  />
                                )}
                                {checkType !== "in" && (
                                  <TimingCard
                                    kind="out"
                                    time={att.timeOut}
                                    variance={checkOutVariance}
                                    fallbackStatus={att.statusOut}
                                    t={t}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Frosted Employee Reason Callout */}
                        {reasons.length > 0 ? (
                          <div className="space-y-2">
                            {reasons.map((entry) => (
                              <div
                                key={`${entry.kind}-${entry.text}`}
                                className="rounded-xl border border-[#ff9f0a]/25 bg-[#ff9f0a]/[0.08] px-3.5 py-2.5 backdrop-blur-sm"
                              >
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#b86700] dark:text-[#ffb340]">
                                  {entry.kind === "in"
                                    ? t("reasonAttendanceIn")
                                    : t("reasonAttendanceOut")}
                                </p>
                                <p className="mt-0.5 text-sm text-[var(--text-primary)]">
                                  {entry.text}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs italic text-[var(--text-secondary)]">
                            {t("noAttReason")}
                          </p>
                        )}

                        {/* Optional Admin Feedback */}
                        {req.feedback && (
                          <div className="flex items-start gap-2 rounded-xl border border-white/50 bg-white/45 px-3.5 py-2 text-xs text-[var(--text-secondary)] dark:border-white/10 dark:bg-white/[0.04]">
                            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{t("feedbackLabelText", { text: req.feedback })}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t apple-hairline pt-3">
                        {currentStatus !== "rejected" && (
                          <AppleButton
                            size="sm"
                            variant="danger"
                            loading={busyId === req.id}
                            onClick={() => openDecisionModal(req, "rejected")}
                          >
                            <X className="h-3.5 w-3.5" />
                            {currentStatus === "approved" ? t("reverseToReject") : t("reject")}
                          </AppleButton>
                        )}
                        {currentStatus !== "approved" && (
                          <AppleButton
                            size="sm"
                            variant="primary"
                            loading={busyId === req.id}
                            onClick={() => openDecisionModal(req, "approved")}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {currentStatus === "rejected" ? t("reverseToApprove") : t("approve")}
                          </AppleButton>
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

      <ModalSheet
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title={
          decisionTarget?.decision === "approved"
            ? t("approveRequest")
            : t("rejectRequest")
        }
        footer={
          <>
            <AppleButton
              variant="secondary"
              onClick={() => setDecisionTarget(null)}
            >
              {t("cancel")}
            </AppleButton>
            <AppleButton
              variant={decisionTarget?.decision === "approved" ? "primary" : "danger"}
              onClick={handleConfirmDecision}
              loading={Boolean(decisionTarget && busyId === decisionTarget.req.id)}
            >
              {decisionTarget?.decision === "approved"
                ? t("approve")
                : t("reject")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            {decisionTarget?.decision === "approved"
              ? t("approveReasonConfirm")
              : t("provideFeedbackForRejection")}
          </p>
          <AppleTextarea
            label={
              decisionTarget?.decision === "approved"
                ? t("feedbackOptional")
                : t("feedbackReasonForRejection")
            }
            value={adminFeedback}
            onChange={(e) => setAdminFeedback(e.target.value)}
            placeholder={t("writeFeedback")}
            rows={3}
          />
        </div>
      </ModalSheet>
    </div>
  );
}
