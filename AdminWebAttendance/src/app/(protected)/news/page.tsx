"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Eye, Megaphone, Plus, Search } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchAllCompanyNewsSeen,
  fetchNewsByCompany,
} from "@/lib/firebase/repositories/news";
import { formatDateDisplay, stripRichText } from "@/lib/utils/time";
import { isNewsExpired, type NewsItem, type NewsSeen } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";

export default function NewsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [items, setItems] = useState<NewsItem[]>([]);
  const [seenByNewsId, setSeenByNewsId] = useState<Record<string, NewsSeen[]>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"active" | "expired" | "all">("active");
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      const list = await fetchNewsByCompany(activeCompany.id);
      setItems(list);
      const seenMap = await fetchAllCompanyNewsSeen(list.map((n) => n.id)).catch(
        () => ({}),
      );
      setSeenByNewsId(seenMap);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [activeCompany, toast]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((n) => {
      const expired = isNewsExpired(n);
      if (tab === "active" && expired) return false;
      if (tab === "expired" && !expired) return false;
      if (!q) return true;
      return (
        (n.title ?? "").toLowerCase().includes(q) ||
        stripRichText(n.description).toLowerCase().includes(q)
      );
    });
  }, [items, tab, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("newsAndAnnouncements")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("newsSubtitle")}
          </p>
        </div>
        <Link href="/news/new">
          <AppleButton variant="primary">
            <Plus className="h-4 w-4" />
            {t("createAnnouncement")}
          </AppleButton>
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={tab}
          onChange={(v) => setTab(v as "active" | "expired" | "all")}
          options={[
            { value: "active", label: t("active") },
            { value: "expired", label: t("statusExpired") },
            { value: "all", label: t("all") },
          ]}
        />
        <div className="w-full sm:w-64">
          <AppleInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchNews")}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-7 w-7" />}
          title={t("noAnnouncements")}
          subtitle={t("noAnnouncementsSub")}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((n) => {
            const expired = isNewsExpired(n);
            const readers = seenByNewsId[n.id] ?? [];
            const isUnread =
              !expired &&
              Boolean(user?.uid) &&
              !readers.some((r) => r.userId === user?.uid);
            const reactionCount = readers.filter((r) => Boolean(r.reaction)).length;

            return (
              <Link key={n.id} href={`/news/${n.id}`} className="block h-full">
                <GlassCard interactive className="flex h-full flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    {n.imagesUrl[0] && (
                      <div className="aspect-video w-full overflow-hidden rounded-2xl bg-[var(--bg-subtle)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={n.imagesUrl[0]}
                          alt={n.title ?? ""}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-2 text-base font-bold text-[var(--text-primary)]">
                        {n.title || t("untitledAnnouncement")}
                      </h3>
                      <div className="flex shrink-0 items-center gap-1">
                        {isUnread && <StatusBadge label="NEW" tone="blue" />}
                        <StatusBadge
                          label={expired ? t("statusExpired") : t("statusActive")}
                          tone={expired ? "neutral" : "green"}
                        />
                      </div>
                    </div>
                    <p className="line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {stripRichText(n.description)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t apple-hairline pt-3 text-[11px] text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDateDisplay(n.publicAt ?? n.createdAt, lang)}
                    </span>
                    <span className="flex items-center gap-2.5">
                      {reactionCount > 0 && <span>👍 {reactionCount}</span>}
                      <span className="flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" />
                        {readers.length}
                      </span>
                    </span>
                  </div>
                </GlassCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
