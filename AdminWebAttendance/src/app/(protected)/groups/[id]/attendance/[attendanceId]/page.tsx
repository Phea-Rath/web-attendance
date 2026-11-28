"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Clock, Save, Star, Trash2 } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  deleteGroupAttendance,
  fetchGroupAttendanceById,
  fetchGroupById,
  updateGroupAttendanceRecord,
} from "@/lib/firebase/repositories/group";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import {
  formatDateTimeDisplay,
  formatTimeDisplay,
  isSameDay,
  to24HourInput,
  toYmd,
} from "@/lib/utils/time";
import type { Group, GroupAttendance, Profile } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

export default function GroupAttendanceDetailPage() {
  const params = useParams<{ id: string; attendanceId: string }>();
  const router = useRouter();
  const toast = useToast();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group | null>(null);
  const [att, setAtt] = useState<GroupAttendance | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [statusIn, setStatusIn] = useState("Present");
  const [statusOut, setStatusOut] = useState("Present");
  const [timeIn24, setTimeIn24] = useState("08:00");
  const [timeOut24, setTimeOut24] = useState("17:00");
  const [overnight, setOvernight] = useState(false);
  const [reasonIn, setReasonIn] = useState("");
  const [reasonOut, setReasonOut] = useState("");
  const [ratingStar, setRatingStar] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!params.id || !params.attendanceId) return;
    queueMicrotask(() => {
      setLoading(true);
      Promise.all([
        fetchGroupById(params.id),
        fetchGroupAttendanceById(params.attendanceId),
      ])
        .then(async ([g, record]) => {
          setGroup(g);
          setAtt(record);
          if (record) {
            const uid = record.userId ?? record.createdBy ?? "";
            if (uid) {
              const pMap = await fetchProfilesByUserIds([uid]);
              setProfile(pMap[uid] ?? null);
            }
            setStatusIn(record.statusIn ?? "Present");
            setStatusOut(record.statusOut ?? "Present");
            setTimeIn24(
              record.timeIn ? to24HourInput(formatTimeDisplay(record.timeIn)) || "08:00" : "",
            );
            setTimeOut24(
              record.timeOut ? to24HourInput(formatTimeDisplay(record.timeOut)) || "17:00" : "",
            );
            setOvernight(
              Boolean(record.timeIn && record.timeOut && !isSameDay(record.timeIn, record.timeOut)),
            );
            setReasonIn(record.reasonIn ?? "");
            setReasonOut(record.reasonOut ?? "");
            setRatingStar(record.ratingStar ? String(record.ratingStar) : "");
          }
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [params.id, params.attendanceId]);

  const handleSave = async () => {
    if (!att) return;
    const baseDate = att.timeIn ?? att.createdAt ?? new Date();
    const ymd = toYmd(baseDate);
    const [y, m, d] = ymd.split("-").map(Number);

    const makeTime = (t24: string, addDay = false): Date | null => {
      if (!t24) return null;
      const [hh, mm] = t24.split(":").map(Number);
      const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
      if (addDay) dt.setDate(dt.getDate() + 1);
      return dt;
    };

    setSaving(true);
    try {
      await updateGroupAttendanceRecord(att.id, {
        statusIn,
        statusOut,
        timeIn: makeTime(timeIn24, false),
        timeOut: makeTime(timeOut24, overnight),
        reasonIn,
        reasonOut,
        ratingStar: ratingStar ? Number(ratingStar) : null,
      });
      toast.success(t("grpAttUpdated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!att) return;
    setSaving(true);
    try {
      await deleteGroupAttendance(att.id);
      toast.success(t("grpAttDeleted"));
      router.replace(`/groups/${params.id}/attendance`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
      </div>
    );
  }

  if (!att) {
    return (
      <GlassCard className="py-12 text-center text-sm text-[var(--text-secondary)]">
        {t("grpAttNotFound")}
      </GlassCard>
    );
  }

  const mName = profile?.name ?? att.userId ?? t("member");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/groups/${params.id}/attendance`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToGroupLogs", { name: group?.name ?? t("group") })}
        </Link>
        <AppleButton
          variant="danger"
          size="sm"
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("delete")}
        </AppleButton>
      </div>

      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <ProfileAvatar src={profile?.profileUrl} name={mName} size="lg" />
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">{mName}</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {group?.name ?? t("group")} · {formatDateTimeDisplay(att.createdAt, lang)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {att.statusIn && <StatusBadge label={att.statusIn} />}
          {att.ratingStar && <StatusBadge label={`★ ${att.ratingStar}`} tone="gold" />}
        </div>
      </GlassCard>

      <GlassCard className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <Clock className="h-4 w-4 text-[#007aff]" />
          {t("editCheckRecord")}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <AppleInput
            label={t("checkIn")}
            type="time"
            value={timeIn24}
            onChange={(e) => setTimeIn24(e.target.value)}
          />
          <AppleSelect
            label={t("inStatus")}
            value={statusIn}
            onChange={(e) => setStatusIn(e.target.value)}
          >
            <option value="Present">{t("present")}</option>
            <option value="late">{t("late")}</option>
            <option value="approved">{t("approved")}</option>
          </AppleSelect>

          <AppleInput
            label={t("checkOut")}
            type="time"
            value={timeOut24}
            onChange={(e) => setTimeOut24(e.target.value)}
          />
          <AppleSelect
            label={t("outStatus")}
            value={statusOut}
            onChange={(e) => setStatusOut(e.target.value)}
          >
            <option value="Present">{t("onTime")}</option>
            <option value="early_out">{t("earlyOut")}</option>
            <option value="approved">{t("approved")}</option>
          </AppleSelect>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={overnight}
            onChange={(e) => setOvernight(e.target.checked)}
            className="h-4 w-4 accent-[#1A2B4C]"
          />
          <span>{t("overnightCheckout")}</span>
        </label>

        <AppleTextarea
          label={t("reasonAttendanceIn")}
          rows={2}
          value={reasonIn}
          onChange={(e) => setReasonIn(e.target.value)}
        />
        <AppleTextarea
          label={t("reasonAttendanceOut")}
          rows={2}
          value={reasonOut}
          onChange={(e) => setReasonOut(e.target.value)}
        />

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            {t("rating")}
          </label>
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRatingStar(String(n))}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  ratingStar === String(n)
                    ? "border-[#C6A033] bg-[#C6A033]/20 text-[#9c7813] dark:text-[#f5d061]"
                    : "apple-hairline bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                <Star className="h-3.5 w-3.5 fill-current" />
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <AppleButton onClick={handleSave} loading={saving}>
            <Save className="h-4 w-4" />
            {t("saveChanges")}
          </AppleButton>
        </div>
      </GlassCard>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        title={t("deleteAttRecord")}
        message={t("deleteGrpAttConfirm")}
        confirmLabel={t("delete")}
        destructive
        loading={saving}
      />
    </div>
  );
}
