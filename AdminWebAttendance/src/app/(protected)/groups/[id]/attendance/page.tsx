"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronRight, FileSpreadsheet, Search, Star } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchGroupAttendances,
  fetchGroupById,
} from "@/lib/firebase/repositories/group";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import { enumerateDates } from "@/lib/domain/reports";
import { exportGroupAttendanceExcel } from "@/lib/export/excelExport";
import { formatDateTimeDisplay, toYmd } from "@/lib/utils/time";
import type { Group, GroupAttendance, Profile } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

export default function GroupAttendancePage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group | null>(null);
  const [records, setRecords] = useState<GroupAttendance[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!params.id || !activeCompany?.id) return;
    const companyId = activeCompany.id;
    const groupId = params.id;
    queueMicrotask(() => {
      setLoading(true);
      Promise.all([
        fetchGroupById(groupId),
        fetchGroupAttendances(companyId, groupId),
      ])
        .then(async ([g, recs]) => {
          setGroup(g);
          setRecords(recs);
          const pMap = await fetchProfilesByUserIds(
            recs
              .flatMap((r) => [r.userId ?? "", r.createdBy ?? ""])
              .filter(Boolean),
          );
          setProfiles(pMap);
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [params.id, activeCompany?.id]);

  const userNames = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(profiles).map(([uid, p]) => [uid, p.name ?? uid]),
      ),
    [profiles],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      const uid = r.userId ?? r.createdBy ?? "";
      const name = (profiles[uid]?.name ?? uid).toLowerCase();
      return (
        name.includes(q) ||
        (r.reasonIn ?? "").toLowerCase().includes(q) ||
        (r.reasonOut ?? "").toLowerCase().includes(q)
      );
    });
  }, [records, profiles, search]);

  const handleExport = async () => {
    if (!group) return;
    const dateColumns =
      group.startDate && group.endDate
        ? enumerateDates(group.startDate, group.endDate).map((d) => toYmd(d))
        : undefined;
    await exportGroupAttendanceExcel({
      group,
      records,
      userNameMap: userNames,
      dateColumns,
    });
    toast.success(t("grpExcelExported"));
  };

  return (
    <div className="space-y-6">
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
            {t("grpAttendanceLogs", { name: group?.name ?? t("group") })}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-56">
            <AppleInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("filterMemberReason")}
              leftIcon={<Search className="h-3.5 w-3.5" />}
            />
          </div>
          <AppleButton size="sm" onClick={handleExport} disabled={records.length === 0}>
            <FileSpreadsheet className="h-4 w-4" />
            {t("exportMatrixExcel")}
          </AppleButton>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t("grpNoCheckins")}
          subtitle={t("grpNoCheckinsSub")}
        />
      ) : (
        <GlassCard padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b apple-hairline bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <th className="px-4 py-3 font-semibold">{t("member")}</th>
                  <th className="px-4 py-3 font-semibold">{t("checkIn")}</th>
                  <th className="px-4 py-3 font-semibold">{t("inStatus")}</th>
                  <th className="px-4 py-3 font-semibold">{t("checkOut")}</th>
                  <th className="px-4 py-3 font-semibold">{t("outStatus")}</th>
                  <th className="px-4 py-3 font-semibold">{t("rating")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("details")}</th>
                </tr>
              </thead>
              <tbody className="divide-y apple-hairline tabular-nums">
                {filtered.map((r) => {
                  const uid = r.userId ?? r.createdBy ?? "";
                  const prof = uid ? profiles[uid] : undefined;
                  const mName = prof?.name ?? uid ?? t("member");
                  return (
                    <tr key={r.id} className="hover:bg-[var(--bg-subtle)] transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          href={`/groups/${params.id}/attendance/${r.id}`}
                          className="flex items-center gap-2.5 font-semibold text-[var(--text-primary)] hover:text-[#007aff]"
                        >
                          <ProfileAvatar src={prof?.profileUrl} name={mName} size="sm" />
                          <span>{mName}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3">{formatDateTimeDisplay(r.timeIn, lang)}</td>
                      <td className="px-4 py-3">
                        {r.statusIn && <StatusBadge label={r.statusIn} />}
                      </td>
                      <td className="px-4 py-3">{formatDateTimeDisplay(r.timeOut, lang)}</td>
                      <td className="px-4 py-3">
                        {r.statusOut && <StatusBadge label={r.statusOut} />}
                      </td>
                      <td className="px-4 py-3">
                        {r.ratingStar ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#C6A033]">
                            <Star className="h-3.5 w-3.5 fill-current" />
                            {r.ratingStar}
                          </span>
                        ) : (
                          "--"
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Link
                          href={`/groups/${params.id}/attendance/${r.id}`}
                          className="inline-flex items-center gap-1 font-medium text-[#007aff] hover:underline"
                        >
                          {t("open")} <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
