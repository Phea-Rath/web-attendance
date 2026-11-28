"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  CheckSquare,
  Edit3,
  Globe,
  Power,
  QrCode,
  Trash2,
  Users,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  deleteGroup,
  fetchGroupById,
  fetchGroupDetails,
  fetchGroupOnlyDays,
  toggleGroupPublishOrStatusCF,
} from "@/lib/firebase/repositories/group";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import { formatDateDisplay } from "@/lib/utils/time";
import type { Group, GroupDetail, GroupOnlyDay, Profile } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

export default function GroupDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group | null>(null);
  const [details, setDetails] = useState<GroupDetail[]>([]);
  const [days, setDays] = useState<GroupOnlyDay[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [selectedMember, setSelectedMember] = useState<GroupDetail | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const load = async () => {
    if (!params.id) return;
    setLoading(true);
    try {
      const [g, dList, oList] = await Promise.all([
        fetchGroupById(params.id),
        fetchGroupDetails(params.id),
        fetchGroupOnlyDays(params.id),
      ]);
      setGroup(g);
      setDetails(dList);
      setDays(oList);
      const pMap = await fetchProfilesByUserIds(
        dList.map((d) => d.userId ?? "").filter(Boolean),
      );
      setProfiles(pMap);
    } catch (err) {
      console.error(err);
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

  const handleToggleStatus = async () => {
    if (!group) return;
    const nextStatus = group.status === "active" ? "inactive" : "active";
    setToggling(true);
    try {
      await toggleGroupPublishOrStatusCF({
        group,
        details,
        days,
        status: nextStatus,
        lang,
      });
      toast.success(t("grpMarkedAs", { status: nextStatus === "active" ? t("statusActive") : t("statusInactive") }));
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setToggling(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!group) return;
    const nextPublish = !group.isPublish;
    setToggling(true);
    try {
      await toggleGroupPublishOrStatusCF({
        group,
        details,
        days,
        isPublish: nextPublish,
        lang,
      });
      toast.success(
        nextPublish ? t("grpPublished") : t("grpUnpublished"),
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!group) return;
    setDeleting(true);
    try {
      await deleteGroup(group.id);
      toast.success(t("grpDeleted"));
      router.replace("/groups");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
      </div>
    );
  }

  if (!group) {
    return (
      <GlassCard className="py-12 text-center text-sm text-[var(--text-secondary)]">
        {t("grpNotFound")}
      </GlassCard>
    );
  }

  const selectedProfile =
    selectedMember?.userId ? profiles[selectedMember.userId] : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/groups"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToPage", { page: t("groups") })}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={handleToggleStatus}
            loading={toggling}
          >
            <Power className="h-3.5 w-3.5" />
            {group.status === "active" ? t("deactivate") : t("activateBtn")}
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={handleTogglePublish}
            loading={toggling}
          >
            <Globe className="h-3.5 w-3.5" />
            {group.isPublish ? t("unpublish") : t("publish")}
          </AppleButton>
          <Link href={`/groups/${group.id}/qr`}>
            <AppleButton variant="secondary" size="sm">
              <QrCode className="h-3.5 w-3.5" />
              {t("groupQr")}
            </AppleButton>
          </Link>
          <Link href={`/groups/${group.id}/check-in`}>
            <AppleButton variant="primary" size="sm">
              <CheckSquare className="h-3.5 w-3.5" />
              {t("checkInManagement")}
            </AppleButton>
          </Link>
          <Link href={`/groups/${group.id}/attendance`}>
            <AppleButton variant="gold" size="sm">
              <BarChart3 className="h-3.5 w-3.5" />
              {t("attendanceReport")}
            </AppleButton>
          </Link>
          <Link href={`/groups/${group.id}/edit`}>
            <AppleButton variant="secondary" size="sm">
              <Edit3 className="h-3.5 w-3.5" />
              {t("edit")}
            </AppleButton>
          </Link>
          <AppleButton
            variant="danger"
            size="sm"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </AppleButton>
        </div>
      </div>

      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            {group.name}
          </h1>
          <div className="flex items-center gap-2">
            <StatusBadge label={group.type} tone="blue" />
            <StatusBadge
              label={group.isPublish ? t("statusPublished") : t("statusDraft")}
              tone={group.isPublish ? "green" : "neutral"}
            />
            <StatusBadge label={group.status} />
          </div>
        </div>
        {group.description && (
          <p className="text-sm text-[var(--text-secondary)]">{group.description}</p>
        )}
        <div className="flex flex-wrap gap-4 text-xs text-[var(--text-secondary)] tabular-nums">
          <span>
            {t("datesLabel")} {formatDateDisplay(group.startDate, lang)} →{" "}
            {formatDateDisplay(group.endDate, lang)}
          </span>
          {group.address && <span>{t("locationValue", { value: group.address })}</span>}
          {group.publishExpired && (
            <span>{t("publishExpires", { date: formatDateDisplay(group.publishExpired, lang) })}</span>
          )}
        </div>
      </GlassCard>

      {days.length > 0 && (
        <GlassCard className="space-y-3">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            {t("scheduledTimeRules")}
          </h2>
          <div className="flex flex-wrap gap-2">
            {days.map((d) => (
              <div
                key={d.id}
                className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs tabular-nums"
              >
                <strong>{d.dayName}</strong>: {d.startTime} — {d.endTime}
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <GlassCard className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[var(--text-secondary)]" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            {t("assignedMembers", { count: details.length })}
          </h2>
        </div>

        <div className="divide-y apple-hairline">
          {details.map((d) => {
            const prof = d.userId ? profiles[d.userId] : undefined;
            const mName = prof?.name ?? d.userId ?? t("member");
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedMember(d)}
                className="flex w-full items-center justify-between py-2.5 px-2 text-left text-xs hover:bg-[var(--bg-subtle)] rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ProfileAvatar src={prof?.profileUrl} name={mName} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--text-primary)]">
                      {mName}
                    </p>
                    {d.reason && (
                      <p className="text-[var(--text-secondary)] truncate">
                        {t("noteValue", { note: d.reason })}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {d.isAllowReject && <StatusBadge label={t("canDecline")} tone="gold" />}
                  <StatusBadge label={d.status} />
                </div>
              </button>
            );
          })}
        </div>
      </GlassCard>

      <ModalSheet
        open={Boolean(selectedMember)}
        onClose={() => setSelectedMember(null)}
        title={t("memberDetails")}
        subtitle={group.name ?? ""}
      >
        {selectedMember && (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <ProfileAvatar
                src={selectedProfile?.profileUrl}
                name={selectedProfile?.name ?? "Member"}
                size="lg"
              />
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {selectedProfile?.name ?? selectedMember.userId ?? t("member")}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {selectedProfile?.email ?? selectedProfile?.phone ?? "--"}
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <p className="text-[var(--text-secondary)]">{t("invitationStatus")}</p>
                <div className="mt-1">
                  <StatusBadge label={selectedMember.status} />
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <p className="text-[var(--text-secondary)]">{t("allowedToDecline")}</p>
                <p className="mt-1 font-semibold text-[var(--text-primary)]">
                  {selectedMember.isAllowReject ? t("yes") : t("no")}
                </p>
              </div>
              {selectedMember.reason && (
                <div className="rounded-xl bg-[var(--bg-subtle)] p-3 sm:col-span-2">
                  <p className="text-[var(--text-secondary)]">{t("memberReason")}</p>
                  <p className="mt-1 font-medium text-[var(--text-primary)]">
                    {selectedMember.reason}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </ModalSheet>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        title={t("deleteGroup")}
        message={t("deleteGroupConfirm", { name: group.name ?? "" })}
        confirmLabel={t("deleteGroup")}
        destructive
        loading={deleting}
      />
    </div>
  );
}
