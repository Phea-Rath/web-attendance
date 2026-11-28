"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Layers, Plus, RefreshCw, Search } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { fetchGroupsByCompany } from "@/lib/firebase/repositories/group";
import { formatDateDisplay } from "@/lib/utils/time";
import type { Group } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";

export default function GroupsPage() {
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const [tab, setTab] = useState<"active" | "inactive" | "expired" | "all">("active");
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");

  const load = async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      const list = await fetchGroupsByCompany(activeCompany.id);
      setGroups(list);
    } catch (err) {
      console.error("Failed to load groups:", err);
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

  const counts = useMemo(
    () => ({
      active: groups.filter((g) => g.status === "active").length,
      inactive: groups.filter((g) => g.status === "inactive").length,
      expired: groups.filter((g) => g.status === "expired").length,
      all: groups.length,
    }),
    [groups],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (tab !== "all" && g.status !== tab) return false;
      if (typeFilter && g.type !== typeFilter) return false;
      if (q) {
        const hay = `${g.name ?? ""} ${g.description ?? ""} ${g.address ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [groups, tab, typeFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("grpTitle")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("grpSubtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
          </AppleButton>
          <Link href="/groups/new">
            <AppleButton>
              <Plus className="h-4 w-4" />
              {t("newGroup")}
            </AppleButton>
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: "active", label: t("statusActive"), count: counts.active },
            { value: "inactive", label: t("statusInactive"), count: counts.inactive },
            { value: "expired", label: t("statusExpired"), count: counts.expired },
            { value: "all", label: t("all"), count: counts.all },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48">
            <AppleInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchGroups")}
              leftIcon={<Search className="h-3.5 w-3.5" />}
            />
          </div>
          <AppleSelect
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">{t("allTypes")}</option>
            <option value="overTime">{t("overtime")}</option>
            <option value="outOfOffice">{t("outOfOfficeShort")}</option>
            <option value="meeting">{t("meetingEvent")}</option>
          </AppleSelect>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title={t("noData")}
          subtitle={t("grpNoDataSub")}
          action={
            <Link href="/groups/new">
              <AppleButton>{t("createFirstGroup")}</AppleButton>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((g) => (
            <Link key={g.id} href={`/groups/${g.id}`}>
              <GlassCard interactive className="h-full space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    {g.name || t("untitledGroup")}
                  </h3>
                  <div className="flex items-center gap-1">
                    <StatusBadge
                      label={g.isPublish ? t("statusPublished") : t("statusDraft")}
                      tone={g.isPublish ? "green" : "neutral"}
                    />
                    <StatusBadge label={g.status} />
                  </div>
                </div>
                <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                  {g.description || g.address || t("noDescription")}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t apple-hairline pt-2.5 text-xs">
                  <StatusBadge label={g.type} tone="blue" />
                  <span className="text-[var(--text-secondary)] tabular-nums">
                    {formatDateDisplay(g.startDate, lang)} → {formatDateDisplay(g.endDate, lang)}
                  </span>
                </div>
                {g.publishExpired && (
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {t("publishExpires", { date: formatDateDisplay(g.publishExpired, lang) })}
                  </p>
                )}
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
