"use client";

import React, { useEffect, useState } from "react";
import { Edit3, FileText, Plus, Trash2 } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  createLeaveType,
  deleteLeaveType,
  fetchLeaveTypes,
  updateLeaveType,
} from "@/lib/firebase/repositories/org";
import type { LeaveType } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleTextarea } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

const DEFAULT_LEAVE_TYPES = [
  { name: "Annual Leave", limitDay: 18, description: "Paid annual vacation entitlement." },
  { name: "Sick Leave", limitDay: 7, description: "Medical or illness recovery leave." },
  { name: "Maternity Leave", limitDay: 90, description: "Statutory maternity leave." },
  { name: "Unpaid Leave", limitDay: 0, description: "Approved unpaid personal leave." },
];

export default function LeaveTypesPage() {
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<LeaveType[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LeaveType | null>(null);
  const [name, setName] = useState("");
  const [limitDay, setLimitDay] = useState("18");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LeaveType | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      let list = await fetchLeaveTypes(activeCompany.id);
      if (list.length === 0) {
        await Promise.all(
          DEFAULT_LEAVE_TYPES.map((d) => createLeaveType(activeCompany.id, d)),
        );
        list = await fetchLeaveTypes(activeCompany.id);
      }
      setItems(list);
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

  const openCreate = () => {
    setEditing(null);
    setName("");
    setLimitDay("18");
    setDescription("");
    setModalOpen(true);
  };

  const openEdit = (lt: LeaveType) => {
    setEditing(lt);
    setName(lt.name ?? "");
    setLimitDay(lt.limitDay ? String(lt.limitDay) : "");
    setDescription(lt.description ?? "");
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!activeCompany?.id || !name.trim()) {
      toast.warning(t("ltNameRequired"));
      return;
    }
    const parsedLimit = limitDay.trim() ? Number(limitDay) : null;
    if (parsedLimit !== null && (Number.isNaN(parsedLimit) || parsedLimit < 0)) {
      toast.warning(t("ltDayLimitNegative"));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name,
        limitDay: parsedLimit,
        description,
      };
      if (editing) {
        await updateLeaveType(editing.id, payload);
        toast.success(t("ltUpdated"));
      } else {
        await createLeaveType(activeCompany.id, payload);
        toast.success(t("ltCreated"));
      }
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
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("leaveTypes")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("ltSubtitle")}
          </p>
        </div>
        <AppleButton onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t("addLeaveType")}
        </AppleButton>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title={t("ltNone")}
          subtitle={t("ltNoneSub")}
          action={<AppleButton onClick={openCreate}>{t("addLeaveType")}</AppleButton>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((lt) => (
            <GlassCard key={lt.id} className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {lt.name}
                  </h3>
                  {lt.limitDay !== null && lt.limitDay !== undefined && (
                    <StatusBadge label={t("daysPerYearCount", { count: lt.limitDay ?? 0 })} tone="blue" />
                  )}
                </div>
                {lt.description && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    {lt.description}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(lt)}
                  className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(lt)}
                  className="rounded-xl p-2 text-[var(--text-secondary)] hover:text-[#ff3b30] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("editLeaveType") : t("newLeaveType")}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setModalOpen(false)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton onClick={handleSave} loading={saving}>
              {t("saveLeaveType")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <AppleInput
            label={t("leaveTypeName")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("egAnnualLeave")}
          />
          <AppleInput
            label={t("annualAllowanceDays")}
            type="number"
            value={limitDay}
            onChange={(e) => setLimitDay(e.target.value)}
            placeholder="18"
          />
          <AppleTextarea
            label={t("description")}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("policyNotes")}
          />
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await deleteLeaveType(deleteTarget.id);
            toast.success(t("ltDeleted"));
            setDeleteTarget(null);
            await load();
          } catch (err) {
            toast.error(err instanceof Error ? err.message : String(err));
          } finally {
            setDeleting(false);
          }
        }}
        loading={deleting}
        title={t("ltDeleteTitle")}
        message={t("ltDeleteMsg", { name: deleteTarget?.name ?? "" })}
        confirmLabel={t("delete")}
      />
    </div>
  );
}
