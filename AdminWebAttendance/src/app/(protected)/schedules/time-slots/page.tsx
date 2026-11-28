"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, Plus, RefreshCw } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  createTimeSchedule,
  fetchTimeSchedules,
} from "@/lib/firebase/repositories/schedule";
import {
  from24HourInput,
  minutesBetweenTimes,
  normalizeStoredTime,
} from "@/lib/utils/time";
import type { TimeSchedule } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { EmptyState } from "@/components/ui/EmptyState";

export default function TimeSlotsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [slots, setSlots] = useState<TimeSchedule[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [start24, setStart24] = useState("08:00");
  const [end24, setEnd24] = useState("17:00");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchTimeSchedules();
      setSlots(list);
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
  }, []);

  const openCreate = () => {
    setStart24("08:00");
    setEnd24("17:00");
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!user?.uid) return;
    const sStored = normalizeStoredTime(from24HourInput(start24)) ?? from24HourInput(start24);
    const eStored = normalizeStoredTime(from24HourInput(end24)) ?? from24HourInput(end24);
    if (minutesBetweenTimes(sStored, eStored) === 0) {
      toast.warning(t("slotIdentical"));
      return;
    }
    const isDuplicate = slots.some(
      (slot) =>
        (normalizeStoredTime(slot.startTime) ?? slot.startTime) === sStored &&
        (normalizeStoredTime(slot.endTime) ?? slot.endTime) === eStored,
    );
    if (isDuplicate) {
      toast.warning(t("slotExists", { start: sStored, end: eStored }));
      return;
    }
    setSaving(true);
    try {
      await createTimeSchedule(user.uid, sStored, eStored);
      toast.success(t("slotCreated"));
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/schedules"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("backToPage", { page: t("schedules") })}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("shiftTimeSlots")}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
          </AppleButton>
          <AppleButton onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t("addTimeSlot")}
          </AppleButton>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : slots.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-6 w-6" />}
          title={t("noTimeSlots")}
          subtitle={t("noTimeSlotsSub")}
          action={<AppleButton onClick={openCreate}>{t("createFirstSlot")}</AppleButton>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {slots.map((slot) => {
            const mins = minutesBetweenTimes(slot.startTime, slot.endTime);
            const h = Math.floor(mins / 60);
            const m = mins % 60;
            return (
              <GlassCard key={slot.id} className="space-y-1">
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {slot.startTime} — {slot.endTime}
                </p>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {t("durationHm", { h, m })}
                </p>
              </GlassCard>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t("newTimeSlot")}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setModalOpen(false)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton onClick={handleSave} loading={saving}>
              {t("saveTimeSlot")}
            </AppleButton>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <AppleInput
            label={t("startTime")}
            type="time"
            value={start24}
            onChange={(e) => setStart24(e.target.value)}
          />
          <AppleInput
            label={t("endTime")}
            type="time"
            value={end24}
            onChange={(e) => setEnd24(e.target.value)}
          />
        </div>
      </ModalSheet>
    </div>
  );
}
