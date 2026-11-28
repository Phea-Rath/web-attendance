"use client";

import React, { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calendar, Edit3, Eye, Trash2 } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  deleteNewsById,
  fetchNewsById,
  fetchNewsSeenByNewsId,
} from "@/lib/firebase/repositories/news";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import { formatDateTimeDisplay, quillOrTextToHtml } from "@/lib/utils/time";
import {
  isNewsExpired,
  type NewsItem,
  type NewsSeen,
  type Profile,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

export default function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { lang, t } = useI18n();

  const [news, setNews] = useState<NewsItem | null>(null);
  const [seenList, setSeenList] = useState<NewsSeen[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reactionModalOpen, setReactionModalOpen] = useState(false);
  const [reactionFilter, setReactionFilter] = useState<string>("all");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [item, readers] = await Promise.all([
        fetchNewsById(id),
        fetchNewsSeenByNewsId(id),
      ]);
      setNews(item);
      setSeenList(readers);
      if (readers.length > 0) {
        const profMap = await fetchProfilesByUserIds(
          readers.map((r) => r.userId),
        ).catch(() => ({}));
        setProfiles(profMap);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
  }, [loadData]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteNewsById(id);
      toast.success(t("announcementDeleted"));
      router.push("/news");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      setDeleting(false);
    }
  };

  const reactionCounts = useMemo(
    () =>
      seenList.reduce<Record<string, number>>((acc, s) => {
        if (s.reaction) acc[s.reaction] = (acc[s.reaction] ?? 0) + 1;
        return acc;
      }, {}),
    [seenList],
  );

  const filteredReaders = useMemo(() => {
    if (reactionFilter === "all") return seenList;
    return seenList.filter((s) => s.reaction === reactionFilter);
  }, [seenList, reactionFilter]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
      </div>
    );
  }

  if (!news) {
    return (
      <GlassCard className="py-12 text-center">
        <p className="text-sm text-[var(--text-secondary)]">{t("announcementNotFound")}</p>
        <Link href="/news" className="mt-3 inline-block text-xs text-[#007aff]">
          {t("backToPage", { page: t("news") })}
        </Link>
      </GlassCard>
    );
  }

  const expired = isNewsExpired(news);
  const emojiTabs = ["🙏", "❤️", "👏", "👍"];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/news"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToPage", { page: t("news") })}
        </Link>
        <div className="flex items-center gap-2">
          <Link href={`/news/${id}/edit`}>
            <AppleButton variant="secondary" size="sm">
              <Edit3 className="h-4 w-4" />
              {t("edit")}
            </AppleButton>
          </Link>
          <AppleButton
            variant="danger"
            size="sm"
            onClick={() => setDeleteConfirm(true)}
          >
            <Trash2 className="h-4 w-4" />
            {t("delete")}
          </AppleButton>
        </div>
      </div>

      <GlassCard padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">
              {news.title || t("untitledAnnouncement")}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {t("publishedAt", { time: formatDateTimeDisplay(news.publicAt ?? news.createdAt, lang) })}
              </span>
              {news.expiredAt && (
                <span>{t("expiresAt", { time: formatDateTimeDisplay(news.expiredAt, lang) })}</span>
              )}
            </div>
          </div>
          <StatusBadge
            label={expired ? t("statusExpired") : t("statusActive")}
            tone={expired ? "neutral" : "green"}
          />
        </div>

        {/* Rich Content Render */}
        <div
          className="prose prose-sm max-w-none text-[var(--text-primary)] dark:prose-invert"
          dangerouslySetInnerHTML={{
            __html: quillOrTextToHtml(news.description),
          }}
        />

        {news.imagesUrl.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {news.imagesUrl.map((url, idx) => (
              <a
                key={idx}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="overflow-hidden rounded-2xl border apple-hairline bg-[var(--bg-subtle)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`${news.title ?? "Announcement"} image ${idx + 1}`}
                  className="max-h-80 w-full object-cover"
                />
              </a>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Readers & Reactions */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setReactionFilter("all");
              setReactionModalOpen(true);
            }}
            className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)] hover:text-[#007aff] cursor-pointer"
          >
            <Eye className="h-4 w-4 text-[#007aff]" />
            {t("readersReactions", { count: seenList.length })}
          </button>
          <div className="flex flex-wrap gap-2">
            {Object.entries(reactionCounts).map(([emoji, count]) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  setReactionFilter(emoji);
                  setReactionModalOpen(true);
                }}
                className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-medium hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                {emoji} {count}
              </button>
            ))}
          </div>
        </div>

        {seenList.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            {t("noReadersYet")}
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {seenList.map((s) => {
              const prof = profiles[s.userId];
              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProfileAvatar
                      src={prof?.profileUrl}
                      name={prof?.name ?? s.userId}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--text-primary)]">
                        {prof?.name ?? s.userId}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {formatDateTimeDisplay(s.updatedAt ?? s.createdAt, lang)}
                      </p>
                    </div>
                  </div>
                  {s.reaction && <span className="text-base">{s.reaction}</span>}
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      <ModalSheet
        open={reactionModalOpen}
        onClose={() => setReactionModalOpen(false)}
        title={t("readersReactions", { count: filteredReaders.length })}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <SegmentedControl
            value={reactionFilter}
            onChange={setReactionFilter}
            options={[
              { value: "all", label: t("allCount", { count: seenList.length }) },
              ...emojiTabs.map((em) => ({
                value: em,
                label: `${em} ${reactionCounts[em] ?? 0}`,
              })),
            ]}
          />
          {filteredReaders.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              {t("noReadersMatch")}
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {filteredReaders.map((s) => {
                const prof = profiles[s.userId];
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProfileAvatar
                        src={prof?.profileUrl}
                        name={prof?.name ?? s.userId}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--text-primary)]">
                          {prof?.name ?? s.userId}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {formatDateTimeDisplay(s.updatedAt ?? s.createdAt, lang)}
                        </p>
                      </div>
                    </div>
                    {s.reaction && <span className="text-base">{s.reaction}</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title={t("deleteAnnouncementTitle")}
        message={t("deleteAnnouncementMsg")}
        confirmLabel={t("delete")}
      />
    </div>
  );
}
