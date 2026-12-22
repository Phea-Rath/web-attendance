"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCheck,
  Edit3,
  LogIn,
  LogOut,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  deleteGroupAttendance,
  fetchGroupAttendances,
  fetchGroupById,
  fetchGroupDetails,
  recordAdminGroupCheckInOut,
  updateGroupAttendanceRecord,
} from "@/lib/firebase/repositories/group";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import { enumerateDates } from "@/lib/domain/reports";
import {
  formatDateDisplay,
  formatTimeDisplay,
  isSameDay,
  to24HourInput,
  toYmd,
} from "@/lib/utils/time";
import type { Group, GroupAttendance, GroupDetail, Profile } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

function buildDateTimeFromYmdAndTime24(ymd: string, time24: string, addDay = false): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  const [hh, mm] = time24.split(":").map(Number);
  const res = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
  if (addDay) res.setDate(res.getDate() + 1);
  return res;
}

export default function GroupAdminCheckInPage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group | null>(null);
  const [details, setDetails] = useState<GroupDetail[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [attendances, setAttendances] = useState<GroupAttendance[]>([]);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [selectedDateStr, setSelectedDateStr] = useState(() => toYmd(new Date()));
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "in" | "completed" | "absent">("all");
  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set());

  // Custom single-member edit modal state
  const [editingMember, setEditingMember] = useState<{
    uid: string;
    name: string;
    att?: GroupAttendance;
  } | null>(null);
  const [customIn24, setCustomIn24] = useState("08:00");
  const [customOut24, setCustomOut24] = useState("17:00");
  const [overnightOut, setOvernightOut] = useState(false);
  const [customStatusIn, setCustomStatusIn] = useState("Present");
  const [customStatusOut, setCustomStatusOut] = useState("Present");
  const [customReasonIn, setCustomReasonIn] = useState("");
  const [customReasonOut, setCustomReasonOut] = useState("");
  const [customRating, setCustomRating] = useState<string>("");
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const load = async () => {
    if (!params.id || !activeCompany?.id) return;
    setLoading(true);
    try {
      const [g, dList, recs] = await Promise.all([
        fetchGroupById(params.id),
        fetchGroupDetails(params.id),
        fetchGroupAttendances(activeCompany.id, params.id),
      ]);
      const approvedList = dList.filter((d) => d.status === "approved");
      const pMap = await fetchProfilesByUserIds(
        approvedList.map((d) => d.userId ?? "").filter(Boolean),
      );
      setGroup(g);
      setDetails(approvedList);
      setProfiles(pMap);
      setAttendances(recs);
      if (g?.startDate && g?.endDate) {
        const todayYmd = toYmd(new Date());
        const startYmd = toYmd(g.startDate);
        const endYmd = toYmd(g.endDate);
        if (todayYmd < startYmd || todayYmd > endYmd) {
          setSelectedDateStr(startYmd);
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

  const dateStrip = useMemo(() => {
    if (!group?.startDate) return [new Date()];
    const end = group.endDate ?? group.startDate;
    return enumerateDates(group.startDate, end).slice(0, 45);
  }, [group]);

  const selectedDate = useMemo(
    () => (selectedDateStr ? new Date(`${selectedDateStr}T00:00:00`) : new Date()),
    [selectedDateStr],
  );

  const memberRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return details
      .map((d) => {
        const uid = d.userId ?? "";
        const prof = uid ? profiles[uid] : undefined;
        const rec = attendances.find(
          (a) =>
            (a.userId === uid || a.createdBy === uid) &&
            isSameDay(a.timeIn ?? a.createdAt, selectedDate),
        );
        return { detail: d, uid, prof, rec };
      })
      .filter(({ uid, prof, rec }) => {
        if (!uid) return false;
        const checkedIn = Boolean(rec?.timeIn);
        const checkedOut = Boolean(rec?.timeOut);
        if (statusFilter === "in" && (!checkedIn || checkedOut)) return false;
        if (statusFilter === "completed" && !checkedOut) return false;
        if (statusFilter === "absent" && checkedIn) return false;
        if (q) {
          const mName = (prof?.name ?? uid).toLowerCase();
          if (!mName.includes(q)) return false;
        }
        return true;
      });
  }, [details, profiles, attendances, selectedDate, statusFilter, search]);

  const handleQuickAction = async (
    uid: string,
    action: "in" | "out" | "full",
    existingId?: string,
  ) => {
    if (!activeCompany?.id || !group) return;
    setBusyUid(uid);
    try {
      const nowTime = new Date();
      const stamp = new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
        nowTime.getHours(),
        nowTime.getMinutes(),
        0,
      );
      await recordAdminGroupCheckInOut({
        companyId: activeCompany.id,
        groupId: group.id,
        employeeUserId: uid,
        action,
        status: "Present",
        timeIn: stamp,
        timeOut: action === "full" ? buildDateTimeFromYmdAndTime24(selectedDateStr, "17:00") : stamp,
        existingAttendanceId: existingId,
      });
      toast.success(
        action === "in"
          ? t("checkedInToast")
          : action === "out"
            ? t("checkedOutToast")
            : t("fullDayRecorded"),
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleBatch = async (action: "in" | "out" | "full") => {
    if (!activeCompany?.id || !group || selectedUids.size === 0) return;
    setBatchBusy(true);
    try {
      const nowTime = new Date();
      const stamp = new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
        nowTime.getHours(),
        nowTime.getMinutes(),
        0,
      );
      for (const uid of selectedUids) {
        const rec = attendances.find(
          (a) =>
            (a.userId === uid || a.createdBy === uid) &&
            isSameDay(a.timeIn ?? a.createdAt, selectedDate),
        );
        if (action === "in" && rec?.timeIn) continue;
        if (action === "out" && (!rec?.timeIn || rec?.timeOut)) continue;
        await recordAdminGroupCheckInOut({
          companyId: activeCompany.id,
          groupId: group.id,
          employeeUserId: uid,
          action,
          status: "Present",
          timeIn: buildDateTimeFromYmdAndTime24(selectedDateStr, "08:00"),
          timeOut: action === "full" ? buildDateTimeFromYmdAndTime24(selectedDateStr, "17:00") : stamp,
          existingAttendanceId: rec?.id,
        });
      }
      toast.success(t("batchDone", { action: action === "in" ? t("checkIn") : action === "out" ? t("checkOut") : t("fullDay"), count: selectedUids.size }));
      setSelectedUids(new Set());
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBatchBusy(false);
    }
  };

  const openEditModal = (uid: string, name: string, att?: GroupAttendance) => {
    setEditingMember({ uid, name, att });
    setCustomIn24(att?.timeIn ? to24HourInput(formatTimeDisplay(att.timeIn)) || "08:00" : "08:00");
    setCustomOut24(att?.timeOut ? to24HourInput(formatTimeDisplay(att.timeOut)) || "17:00" : "17:00");
    setOvernightOut(
      Boolean(att?.timeIn && att?.timeOut && !isSameDay(att.timeIn, att.timeOut)),
    );
    setCustomStatusIn(att?.statusIn ?? "Present");
    setCustomStatusOut(att?.statusOut ?? "Present");
    setCustomReasonIn(att?.reasonIn ?? "");
    setCustomReasonOut(att?.reasonOut ?? "");
    setCustomRating(att?.ratingStar ? String(att.ratingStar) : "");
  };

  const handleSaveCustomModal = async () => {
    if (!editingMember || !activeCompany?.id || !group) return;
    const tIn = buildDateTimeFromYmdAndTime24(selectedDateStr, customIn24);
    const tOut = buildDateTimeFromYmdAndTime24(
      selectedDateStr,
      customOut24,
      overnightOut,
    );
    const ratingVal = customRating ? Number(customRating) : null;
    setBatchBusy(true);
    try {
      if (editingMember.att) {
        await updateGroupAttendanceRecord(editingMember.att.id, {
          statusIn: customStatusIn,
          statusOut: customStatusOut,
          timeIn: tIn,
          timeOut: tOut,
          reasonIn: customReasonIn,
          reasonOut: customReasonOut,
          ratingStar: ratingVal,
        });
      } else {
        await recordAdminGroupCheckInOut({
          companyId: activeCompany.id,
          groupId: group.id,
          employeeUserId: editingMember.uid,
          action: "full",
          statusIn: customStatusIn,
          statusOut: customStatusOut,
          reasonIn: customReasonIn,
          reasonOut: customReasonOut,
          timeIn: tIn,
          timeOut: tOut,
          ratingStar: ratingVal,
        });
      }
      toast.success(t("memberAttUpdated"));
      setEditingMember(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBatchBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setBatchBusy(true);
    try {
      await deleteGroupAttendance(deleteTargetId);
      toast.success(t("attRecordDeleted"));
      setDeleteTargetId(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBatchBusy(false);
    }
  };

  const isExpiredEvent = group?.endDate
    ? toYmd(group.endDate) < toYmd(new Date())
    : false;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/groups/${params.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("backToName", { name: group?.name ?? t("group") })}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {group?.name ?? t("group")} — {t("checkInManagement")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("checkInMgmtSub")}
          </p>
        </div>
      </div>

      {/* Status Guard Banners */}
      {group && (group.status !== "active" || !group.isPublish || isExpiredEvent) && (
        <GlassCard padding="sm" className="space-y-1 border-[#ff9f0a]/30 bg-[#ff9f0a]/10 text-xs">
          {group.status !== "active" && (
            <p className="flex items-center gap-2 font-medium text-[#b86700] dark:text-[#ffb340]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {t("grpMarkedStatus", { status: group.status ?? "" })}
            </p>
          )}
          {!group.isPublish && (
            <p className="flex items-center gap-2 font-medium text-[#b86700] dark:text-[#ffb340]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {t("grpDraftNotice")}
            </p>
          )}
          {isExpiredEvent && (
            <p className="flex items-center gap-2 font-medium text-[#c62218] dark:text-[#ff6961]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {t("grpEventEnded", { date: formatDateDisplay(group.endDate, lang) })}
            </p>
          )}
        </GlassCard>
      )}

      {/* Multi-day Date Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Calendar className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        {dateStrip.map((d) => {
          const ymd = toYmd(d);
          const active = ymd === selectedDateStr;
          return (
            <button
              key={ymd}
              type="button"
              onClick={() => setSelectedDateStr(ymd)}
              className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                active
                  ? "border-[var(--brand)] bg-[var(--brand)] text-white dark:border-[var(--brand-fill-dark)] dark:bg-[var(--brand-fill-dark)]"
                  : "apple-hairline bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {formatDateDisplay(d, lang)}
            </button>
          );
        })}
      </div>

      {/* Filters & Batch Bar */}
      <GlassCard padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-64">
            <AppleInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchApprovedMembers")}
              leftIcon={<Search className="h-3.5 w-3.5" />}
            />
          </div>
          <SegmentedControl
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: t("all") },
              { value: "in", label: t("checkedIn") },
              { value: "completed", label: t("statusCompleted") },
              { value: "absent", label: t("notIn") },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t apple-hairline pt-2.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedUids(new Set(memberRecords.map((m) => m.uid)))
              }
              className="font-semibold text-[var(--link)] hover:underline cursor-pointer"
            >
              {t("selectVisibleCount", { count: memberRecords.length })}
            </button>
            <span className="text-[var(--text-secondary)]">·</span>
            <button
              type="button"
              onClick={() => setSelectedUids(new Set())}
              className="text-[var(--text-secondary)] hover:underline cursor-pointer"
            >
              {t("uncheckAll", { count: selectedUids.size })}
            </button>
          </div>
          {selectedUids.size > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <AppleButton
                size="sm"
                loading={batchBusy}
                onClick={() => handleBatch("in")}
              >
                {t("batchIn", { count: selectedUids.size })}
              </AppleButton>
              <AppleButton
                size="sm"
                variant="gold"
                loading={batchBusy}
                onClick={() => handleBatch("out")}
              >
                {t("batchOut")}
              </AppleButton>
              <AppleButton
                size="sm"
                variant="secondary"
                loading={batchBusy}
                onClick={() => handleBatch("full")}
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t("fullDay")}
              </AppleButton>
            </div>
          )}
        </div>
      </GlassCard>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : (
        <div className="space-y-3">
          {memberRecords.map(({ uid, prof, rec }) => {
            const checkedIn = Boolean(rec?.timeIn);
            const checkedOut = Boolean(rec?.timeOut);
            const mName = prof?.name ?? uid;
            const checkedBox = selectedUids.has(uid);

            return (
              <GlassCard
                key={uid}
                className="flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={checkedBox}
                    onChange={() => {
                      setSelectedUids((prev) => {
                        const next = new Set(prev);
                        if (next.has(uid)) next.delete(uid);
                        else next.add(uid);
                        return next;
                      });
                    }}
                    className="h-4 w-4 accent-[var(--brand)]"
                  />
                  <ProfileAvatar src={prof?.profileUrl} name={mName} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {mName}
                      </p>
                      {rec?.ratingStar && (
                        <StatusBadge label={`★ ${rec.ratingStar}`} tone="gold" />
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {checkedIn
                        ? t("inTime", { time: formatTimeDisplay(rec?.timeIn) })
                        : t("notCheckedIn")}
                      {checkedOut ? ` · ${t("outTime", { time: formatTimeDisplay(rec?.timeOut) })}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!checkedIn ? (
                    <>
                      <AppleButton
                        size="sm"
                        loading={busyUid === uid}
                        onClick={() => handleQuickAction(uid, "in")}
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        {t("checkIn")}
                      </AppleButton>
                      <AppleButton
                        size="sm"
                        variant="secondary"
                        loading={busyUid === uid}
                        onClick={() => handleQuickAction(uid, "full")}
                      >
                        {t("fullDay")}
                      </AppleButton>
                    </>
                  ) : !checkedOut ? (
                    <AppleButton
                      size="sm"
                      variant="gold"
                      loading={busyUid === uid}
                      onClick={() => handleQuickAction(uid, "out", rec?.id)}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {t("checkOut")}
                    </AppleButton>
                  ) : (
                    <StatusBadge label={t("statusCompleted")} tone="green" />
                  )}

                  <AppleButton
                    size="sm"
                    variant="ghost"
                    onClick={() => openEditModal(uid, mName, rec)}
                    title={t("customStampTitle")}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </AppleButton>

                  {rec && (
                    <AppleButton
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTargetId(rec.id)}
                      title={t("deleteAttRecordLower")}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#ff3b30]" />
                    </AppleButton>
                  )}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Custom Edit / Check-In Modal */}
      <ModalSheet
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={`Edit Event Check-In — ${editingMember?.name ?? ""}`}
        subtitle={formatDateDisplay(selectedDate, lang)}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setEditingMember(null)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton loading={batchBusy} onClick={handleSaveCustomModal}>
              {t("saveRecord")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <AppleInput
              label={t("checkInTime")}
              type="time"
              value={customIn24}
              onChange={(e) => setCustomIn24(e.target.value)}
            />
            <AppleSelect
              label={t("inStatus")}
              value={customStatusIn}
              onChange={(e) => setCustomStatusIn(e.target.value)}
            >
              <option value="Present">{t("present")}</option>
              <option value="late">{t("late")}</option>
              <option value="approved">{t("approved")}</option>
            </AppleSelect>
            <AppleInput
              label={t("checkOutTime")}
              type="time"
              value={customOut24}
              onChange={(e) => setCustomOut24(e.target.value)}
            />
            <AppleSelect
              label={t("outStatus")}
              value={customStatusOut}
              onChange={(e) => setCustomStatusOut(e.target.value)}
            >
              <option value="Present">{t("onTime")}</option>
              <option value="early_out">{t("earlyOut")}</option>
              <option value="approved">{t("approved")}</option>
            </AppleSelect>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={overnightOut}
              onChange={(e) => setOvernightOut(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand)]"
            />
            <span>{t("overnightCheckoutLong")}</span>
          </label>

          <AppleTextarea
            label={t("checkInReasonOpt")}
            rows={2}
            value={customReasonIn}
            onChange={(e) => setCustomReasonIn(e.target.value)}
          />
          <AppleTextarea
            label={t("checkOutReasonOpt")}
            rows={2}
            value={customReasonOut}
            onChange={(e) => setCustomReasonOut(e.target.value)}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              {t("starRating15")}
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCustomRating(String(n))}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    customRating === String(n)
                      ? "border-[#C6A033] bg-[#C6A033]/20 text-[#9c7813] dark:text-[#f5d061]"
                      : "apple-hairline bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {n}
                </button>
              ))}
              {customRating && (
                <button
                  type="button"
                  onClick={() => setCustomRating("")}
                  className="text-xs text-[var(--text-secondary)] underline cursor-pointer"
                >
                  {t("clear")}
                </button>
              )}
            </div>
          </div>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={handleConfirmDelete}
        title={t("deleteCheckinRecord")}
        message={t("deleteCheckinConfirm")}
        confirmLabel={t("delete")}
        destructive
        loading={batchBusy}
      />
    </div>
  );
}
