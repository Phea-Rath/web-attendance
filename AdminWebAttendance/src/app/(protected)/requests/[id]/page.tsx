"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, Edit3, Save, Trash2, X } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  deleteRequestRecord,
  fetchLeaveDetailsForRequest,
  fetchRequestById,
  fetchTimeRangeDetailsForRequest,
  formatRequestTypeLabel,
  markRequestSeen,
  normalizeRequestType,
  saveEditedRequest,
  updateRequestStatusCF,
} from "@/lib/firebase/repositories/request";
import {
  fetchEmployeeWithProfileById,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchLeaveTypes } from "@/lib/firebase/repositories/org";
import {
  fetchDailySchedulesForCompany,
  fetchShiftsForDailies,
  fetchTimeSchedules,
} from "@/lib/firebase/repositories/schedule";
import { ApiRejectedError } from "@/lib/api/client";
import {
  formatDateDisplay,
  from24HourInput,
  to24HourInput,
  toYmd,
} from "@/lib/utils/time";
import type {
  DailySchedule,
  LeaveDetail,
  LeaveType,
  RequestItem,
  Shift,
  TimeRangeDetail,
  TimeSchedule,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

export default function RequestDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [req, setReq] = useState<RequestItem | null>(null);
  const [emp, setEmp] = useState<EmployeeWithProfile | null>(null);
  const [leaveDetails, setLeaveDetails] = useState<LeaveDetail[]>([]);
  const [timeRanges, setTimeRanges] = useState<TimeRangeDetail[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [empDailies, setEmpDailies] = useState<DailySchedule[]>([]);
  const [empShifts, setEmpShifts] = useState<Shift[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSchedule[]>([]);

  const [editMode, setEditMode] = useState(false);
  const [adminReason, setAdminReason] = useState("");
  const [employeeReason, setEmployeeReason] = useState("");
  const [reqType, setReqType] = useState("");
  const [startDateStr, setStartDateStr] = useState("");
  const [endDateStr, setEndDateStr] = useState("");

  const [busy, setBusy] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const load = async () => {
    if (!params.id || !activeCompany?.id) return;
    setLoading(true);
    try {
      const [found, lDetails, tRanges, lTypes, allDailies, slots] = await Promise.all([
        fetchRequestById(params.id),
        fetchLeaveDetailsForRequest(params.id),
        fetchTimeRangeDetailsForRequest(params.id),
        fetchLeaveTypes(activeCompany.id),
        fetchDailySchedulesForCompany(activeCompany.id),
        fetchTimeSchedules(),
      ]);
      setReq(found);
      setLeaveDetails(lDetails);
      setTimeRanges(tRanges);
      setLeaveTypes(lTypes);
      setTimeSlots(slots);

      if (found) {
        if (!found.seen) {
          markRequestSeen(found.id).catch(() => {});
        }
        setAdminReason(found.adminReason ?? "");
        setEmployeeReason(found.employeeReason ?? "");
        setReqType(normalizeRequestType(found.type));
        setStartDateStr(found.startDate ? toYmd(found.startDate) : "");
        setEndDateStr(found.endDate ? toYmd(found.endDate) : "");

        if (found.employeeInCompanyId) {
          const mineDailies = allDailies.filter(
            (d) => d.employeeInCompanyId === found.employeeInCompanyId,
          );
          setEmpDailies(mineDailies);
          const [eRes, shiftList] = await Promise.all([
            fetchEmployeeWithProfileById(found.employeeInCompanyId),
            fetchShiftsForDailies(mineDailies.map((d) => d.id)),
          ]);
          setEmp(eRes);
          setEmpShifts(shiftList);
        }
      }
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
  }, [params.id, activeCompany?.id]);

  const handleDecision = async (decision: "approved" | "rejected") => {
    if (!req) return;
    setBusy(true);
    try {
      await updateRequestStatusCF({
        requestId: req.id,
        status: decision,
        adminReason,
        companyId: activeCompany?.id,
        lang,
      });
      toast.success(
        decision === "approved" ? t("reqApprovedToast") : t("reqRejectedToast"),
      );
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
      setBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!req) return;
    setBusy(true);
    try {
      await saveEditedRequest({
        requestId: req.id,
        type: reqType,
        employeeReason,
        adminReason,
        startDate: startDateStr ? new Date(`${startDateStr}T00:00:00`) : null,
        endDate: endDateStr ? new Date(`${endDateStr}T00:00:00`) : null,
        leaveDetails: leaveDetails.map((d) => ({
          id: d.id,
          dayName: d.dayName ?? "",
          leaveType: d.leaveType ?? "",
          shiftIds: d.shiftIds ?? [],
        })),
        timeRangeDetails: timeRanges.map((tr) => ({
          id: tr.id,
          dayName: tr.dayName ?? "",
          startTime: tr.startTime ?? "",
          endTime: tr.endTime ?? "",
          sourceCollection: tr.sourceCollection,
        })),
      });
      toast.success(t("reqUpdated"));
      setEditMode(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!req) return;
    setBusy(true);
    try {
      await deleteRequestRecord(req.id);
      toast.success(t("reqDeleted"));
      router.replace("/requests");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <ChomnenhLoader />
      </div>
    );
  }

  if (!req) {
    return (
      <GlassCard className="py-12 text-center">
        <p className="text-sm text-[var(--text-secondary)]">{t("reqNotFound")}</p>
        <Link href="/requests" className="mt-3 inline-block text-xs font-semibold text-[var(--link)]">
          ← Back to Requests
        </Link>
      </GlassCard>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/requests"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToPage", { page: t("requests") })}
        </Link>
        <div className="flex items-center gap-2">
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => setEditMode((p) => !p)}
          >
            <Edit3 className="h-3.5 w-3.5" />
            {editMode ? t("cancelEdit") : t("editRequest")}
          </AppleButton>
          <AppleButton
            variant="danger"
            size="sm"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("delete")}
          </AppleButton>
        </div>
      </div>

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ProfileAvatar
              src={emp?.profile?.profileUrl}
              name={emp?.profile?.name ?? t("employee")}
              size="md"
            />
            <div>
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                {emp?.profile?.name ?? t("employee")}
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                {emp?.employee.staffId ? `${t("staffIdValue", { id: emp.employee.staffId })} · ` : ""}
                {formatDateDisplay(req.startDate, lang)} →{" "}
                {formatDateDisplay(req.endDate ?? req.startDate, lang)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {req.type && (
              <StatusBadge label={formatRequestTypeLabel(req.type)} tone="blue" />
            )}
            <StatusBadge label={req.status} />
          </div>
        </div>

        {editMode ? (
          <div className="space-y-4 border-t apple-hairline pt-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <AppleSelect
                label={t("requestType")}
                value={reqType}
                onChange={(e) => setReqType(e.target.value)}
              >
                <option value="leave">{t("leave")}</option>
                <option value="over_time">{t("overtime")}</option>
                <option value="out_of_office">{t("outOfOfficeShort")}</option>
              </AppleSelect>
              <AppleInput
                label={t("startDate")}
                type="date"
                value={startDateStr}
                onChange={(e) => setStartDateStr(e.target.value)}
              />
              <AppleInput
                label={t("endDate")}
                type="date"
                value={endDateStr}
                onChange={(e) => setEndDateStr(e.target.value)}
              />
            </div>

            <AppleTextarea
              label={t("employeeReasonLabel")}
              rows={2}
              value={employeeReason}
              onChange={(e) => setEmployeeReason(e.target.value)}
            />

            {leaveDetails.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t("leaveDaysShifts")}
                </p>
                {leaveDetails.map((ld, idx) => {
                  const slotMap = Object.fromEntries(timeSlots.map((s) => [s.id, s]));
                  const matchingDaily = empDailies.find(
                    (d) =>
                      d.dayName?.toLowerCase() === (ld.dayName ?? "").toLowerCase(),
                  );
                  const dayShifts = matchingDaily
                    ? empShifts.filter((s) => s.dailyId === matchingDaily.id)
                    : [];
                  return (
                    <div
                      key={ld.id}
                      className="space-y-2 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3"
                    >
                      <div className="grid gap-2 sm:grid-cols-2">
                        <AppleInput
                          value={ld.dayName ?? ""}
                          onChange={(e) => {
                            const next = [...leaveDetails];
                            next[idx] = { ...ld, dayName: e.target.value };
                            setLeaveDetails(next);
                          }}
                        />
                        <AppleSelect
                          value={ld.leaveType ?? ""}
                          onChange={(e) => {
                            const next = [...leaveDetails];
                            next[idx] = { ...ld, leaveType: e.target.value };
                            setLeaveDetails(next);
                          }}
                        >
                          <option value={ld.leaveType ?? ""}>
                            {ld.leaveType ?? t("leave")}
                          </option>
                          {leaveTypes.map((lt) => (
                            <option key={lt.id} value={lt.name ?? ""}>
                              {lt.name}
                            </option>
                          ))}
                        </AppleSelect>
                      </div>
                      {dayShifts.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {dayShifts.map((s) => {
                            const ts = s.timeId ? slotMap[s.timeId] : undefined;
                            const selected = (ld.shiftIds ?? []).includes(s.id);
                            return (
                              <label
                                key={s.id}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] cursor-pointer ${
                                  selected
                                    ? "border-[var(--link)] bg-[var(--link)]/12 text-[var(--link)]"
                                    : "apple-hairline bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => {
                                    const current = ld.shiftIds ?? [];
                                    const nextIds = current.includes(s.id)
                                      ? current.filter((id) => id !== s.id)
                                      : [...current, s.id];
                                    const next = [...leaveDetails];
                                    next[idx] = { ...ld, shiftIds: nextIds };
                                    setLeaveDetails(next);
                                  }}
                                  className="h-3.5 w-3.5 accent-[var(--link)]"
                                />
                                <span className="tabular-nums">
                                  {ts ? `${ts.startTime} - ${ts.endTime}` : t("shift")}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {timeRanges.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t("timeRanges")}
                </p>
                {timeRanges.map((tr, idx) => (
                  <div key={tr.id} className="grid gap-2 sm:grid-cols-3">
                    <AppleInput
                      value={tr.dayName ?? ""}
                      onChange={(e) => {
                        const next = [...timeRanges];
                        next[idx] = { ...tr, dayName: e.target.value };
                        setTimeRanges(next);
                      }}
                    />
                    <AppleInput
                      type="time"
                      value={to24HourInput(tr.startTime)}
                      onChange={(e) => {
                        const next = [...timeRanges];
                        next[idx] = { ...tr, startTime: from24HourInput(e.target.value) };
                        setTimeRanges(next);
                      }}
                    />
                    <AppleInput
                      type="time"
                      value={to24HourInput(tr.endTime)}
                      onChange={(e) => {
                        const next = [...timeRanges];
                        next[idx] = { ...tr, endTime: from24HourInput(e.target.value) };
                        setTimeRanges(next);
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            <AppleButton onClick={handleSaveEdit} loading={busy}>
              <Save className="h-4 w-4" />
              {t("saveRequestChanges")}
            </AppleButton>
          </div>
        ) : (
          <div className="space-y-4 border-t apple-hairline pt-4 text-sm">
            <div>
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                {t("employeeReasonLabel")}
              </p>
              <p className="mt-1 text-[var(--text-primary)]">
                {req.employeeReason || "--"}
              </p>
            </div>

            {leaveDetails.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  {t("leaveBreakdown")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {leaveDetails.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs"
                    >
                      <strong>{d.dayName}</strong> · {d.leaveType ?? t("leave")}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {timeRanges.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  {t("timeRanges")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {timeRanges.map((tr) => (
                    <div
                      key={tr.id}
                      className="rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs tabular-nums"
                    >
                      <strong>{tr.dayName}</strong>: {tr.startTime} - {tr.endTime}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </GlassCard>

      {/* Admin Decision Box (Action buttons hidden once decided) */}
      {req.status.toLowerCase() === "pending" ? (
        <GlassCard className="space-y-4">
          <AppleTextarea
            label={t("adminNoteFeedback")}
            rows={2}
            value={adminReason}
            onChange={(e) => setAdminReason(e.target.value)}
            placeholder={t("optionalNoteEmployee")}
          />
          <div className="flex flex-wrap justify-end gap-2.5">
            <AppleButton
              variant="danger"
              loading={busy}
              onClick={() => handleDecision("rejected")}
            >
              <X className="h-4 w-4" />
              {t("reject")}
            </AppleButton>
            <AppleButton
              variant="primary"
              loading={busy}
              onClick={() => handleDecision("approved")}
            >
              <Check className="h-4 w-4" />
              {t("approveRequest")}
            </AppleButton>
          </div>
        </GlassCard>
      ) : (
        <GlassCard className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {t("decisionRecorded")}
            </span>
            <StatusBadge label={req.status} />
          </div>
          {req.adminReason && (
            <p className="text-sm text-[var(--text-primary)]">{req.adminReason}</p>
          )}
        </GlassCard>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        title={t("deleteRequest")}
        message={t("deleteRequestConfirm")}
        confirmLabel={t("delete")}
        destructive
        loading={busy}
      />
    </div>
  );
}
