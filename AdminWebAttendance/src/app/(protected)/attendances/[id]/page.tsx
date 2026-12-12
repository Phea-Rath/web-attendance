"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  GitBranch,
  Smartphone,
  WifiOff,
} from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { fetchAttendanceById } from "@/lib/firebase/repositories/attendance";
import {
  fetchEmployeeWithProfileById,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import {
  fetchDailySchedulesForCompany,
  fetchScheduleOverrides,
  fetchShiftsByIds,
  fetchShiftsForDailies,
  fetchTimeSchedules,
} from "@/lib/firebase/repositories/schedule";
import { formatDateDisplay, toYmd } from "@/lib/utils/time";
import type { Attendance, ScheduleOverride, TimeSchedule } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

function formatDateTimeSeconds(date: Date | null | undefined, lang: "en" | "km"): string {
  if (!date) return "--";
  const datePart = formatDateDisplay(date, lang);
  const timePart = date.toLocaleTimeString(lang === "km" ? "km-KH" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return `${datePart} · ${timePart}`;
}

export default function AttendanceDetailPage() {
  const params = useParams<{ id: string }>();
  const { lang, t } = useI18n();
  const { branches, activeCompany } = useCompany();

  const [loading, setLoading] = useState(true);
  const [att, setAtt] = useState<Attendance | null>(null);
  const [emp, setEmp] = useState<EmployeeWithProfile | null>(null);
  const [scheduledSlot, setScheduledSlot] = useState<TimeSchedule | null>(null);

  useEffect(() => {
    if (!params.id) return;
    queueMicrotask(() => {
      setLoading(true);
      fetchAttendanceById(params.id)
        .then(async (found) => {
          setAtt(found);
          if (!found) return;
          const companyId = found.companyId ?? activeCompany?.id;
          const [empInfo, slots, dailies] = await Promise.all([
            found.employeeInCompanyId
              ? fetchEmployeeWithProfileById(found.employeeInCompanyId)
              : Promise.resolve(null),
            fetchTimeSchedules(),
            companyId ? fetchDailySchedulesForCompany(companyId) : Promise.resolve([]),
          ]);
          setEmp(empInfo);

          let resolvedSlot: TimeSchedule | null =
            slots.find((ts) => ts.id === found.timeId) ?? null;
          if (!resolvedSlot && found.employeeInCompanyId) {
            const empDailies = dailies.filter(
              (d) => d.employeeInCompanyId === found.employeeInCompanyId,
            );
            const ownShifts =
              empDailies.length > 0
                ? await fetchShiftsForDailies(empDailies.map((d) => d.id))
                : [];
            // Approved shift swaps of that day: a covering employee's shift
            // belongs to someone else's schedule, so look it up by id too.
            const refDate = found.timeIn ?? found.timeOut ?? found.createdAt;
            let dayOverride: ScheduleOverride | undefined;
            if (companyId && refDate) {
              const ymd = toYmd(refDate);
              dayOverride = (
                await fetchScheduleOverrides(companyId, ymd, ymd).catch(
                  () => [] as ScheduleOverride[],
                )
              ).find((o) => o.employeeInCompanyId === found.employeeInCompanyId);
            }
            const extraById = await fetchShiftsByIds([
              found.shiftId ?? "",
              ...(dayOverride?.add.map((a) => a.shiftId) ?? []),
            ]);
            const allShifts = [
              ...ownShifts,
              ...Object.values(extraById).filter((x) => !ownShifts.some((s) => s.id === x.id)),
            ];
            const matchedShift =
              allShifts.find((s) => s.id === found.shiftId) ??
              allShifts.find((s) => s.timeId === found.timeId) ??
              null;
            if (matchedShift?.timeId) {
              resolvedSlot = slots.find((ts) => ts.id === matchedShift.timeId) ?? null;
            }
          }
          setScheduledSlot(resolvedSlot);
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [params.id, activeCompany?.id]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <ChomnenhLoader />
      </div>
    );
  }

  if (!att) {
    return (
      <GlassCard className="py-12 text-center">
        <p className="text-sm text-[var(--text-secondary)]">{t("attRecordNotFound")}</p>
        <Link href="/attendances" className="mt-3 inline-block text-xs font-semibold text-[#007aff]">
          {t("backToAttLogs")}
        </Link>
      </GlassCard>
    );
  }

  const branch = branches.find((b) => b.id === att.branchId);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/attendances"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("backToPage", { page: t("attLogsTitle") })}
      </Link>

      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <ProfileAvatar
            src={emp?.profile?.profileUrl}
            name={emp?.profile?.name ?? t("employee")}
            size="lg"
          />
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              {emp?.profile?.name ?? t("employee")}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {emp?.employee.staffId ? `${t("staffIdValue", { id: emp.employee.staffId })} · ` : ""}
              {emp?.profile?.phone ?? emp?.profile?.email ?? ""}
            </p>
            {scheduledSlot && (
              <p className="mt-1 text-xs font-medium text-[#C6A033] tabular-nums">
                {t("scheduledShiftValue", { start: scheduledSlot.startTime ?? "", end: scheduledSlot.endTime ?? "" })}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {att.isOffline && (
            <StatusBadge label={t("offlineSynced")} tone="orange" />
          )}
          {att.isApproved && <StatusBadge label={t("approved")} tone="green" />}
        </div>
      </GlassCard>

      <div className="grid gap-5 md:grid-cols-2">
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Clock className="h-4 w-4 text-[#34c759]" />
              {t("checkIn")}
            </h2>
            {att.statusIn && <StatusBadge label={att.statusIn} />}
          </div>
          <p className="text-base font-semibold tabular-nums text-[var(--text-primary)]">
            {formatDateTimeSeconds(att.timeIn, lang)}
          </p>
          {scheduledSlot?.startTime && (
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              {t("scheduledInValue", { time: scheduledSlot.startTime })}
            </p>
          )}
          {att.reasonIn && (
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3 text-xs">
              <p className="font-semibold text-[var(--text-secondary)]">
                {t("reasonAttendanceIn")}
              </p>
              <p className="mt-1 text-[var(--text-primary)]">{att.reasonIn}</p>
            </div>
          )}
          {att.isApprovedIn && <StatusBadge label={t("checkInReasonApproved")} tone="green" />}
        </GlassCard>

        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Clock className="h-4 w-4 text-[#ff9f0a]" />
              {t("checkOut")}
            </h2>
            {att.statusOut && <StatusBadge label={att.statusOut} />}
          </div>
          <p className="text-base font-semibold tabular-nums text-[var(--text-primary)]">
            {formatDateTimeSeconds(att.timeOut, lang)}
          </p>
          {scheduledSlot?.endTime && (
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              {t("scheduledOutValue", { time: scheduledSlot.endTime })}
            </p>
          )}
          {att.reasonOut && (
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3 text-xs">
              <p className="font-semibold text-[var(--text-secondary)]">
                {t("reasonAttendanceOut")}
              </p>
              <p className="mt-1 text-[var(--text-primary)]">{att.reasonOut}</p>
            </div>
          )}
          {att.isApprovedOut && <StatusBadge label={t("checkOutReasonApproved")} tone="green" />}
        </GlassCard>
      </div>

      <GlassCard className="space-y-3 text-xs">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">{t("scanMetadata")}</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
            <p className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <GitBranch className="h-3.5 w-3.5" /> {t("branches")}
            </p>
            <p className="mt-1 font-semibold text-[var(--text-primary)]">
              {branch?.name ?? activeCompany?.name ?? "--"}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
            <p className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <Smartphone className="h-3.5 w-3.5" /> {t("deviceCode")}
            </p>
            <p className="mt-1 font-mono font-semibold text-[var(--text-primary)] break-all">
              {att.currentDeviceCode ?? "--"}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
            <p className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <WifiOff className="h-3.5 w-3.5" /> {t("syncedAt")}
            </p>
            <p className="mt-1 font-semibold tabular-nums text-[var(--text-primary)]">
              {att.syncedAt ? formatDateTimeSeconds(att.syncedAt, lang) : t("realtime")}
            </p>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
