"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Clock, Play, UsersRound } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { fetchAboutSystems } from "@/lib/firebase/repositories/plan";
import { parseTutorialEntries } from "@/lib/utils/tutorials";
import { DEFAULT_ABOUT_SYSTEMS, type AboutSystems } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

function extractYoutubeEmbed(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    if (u.pathname.startsWith("/shorts/")) {
      return `https://www.youtube.com/embed/${u.pathname.replace("/shorts/", "").split("/")[0]}`;
    }
    if (u.pathname.startsWith("/embed/")) {
      return url;
    }
    const v = u.searchParams.get("v");
    if (v) return `https://www.youtube.com/embed/${v}`;
  } catch {
    // ignore
  }
  return null;
}

// step / detail are message keys.
const WALKTHROUGHS = {
  schedules: [
    {
      step: "tutS1",
      detail: "tutS1D",
    },
    {
      step: "tutS2",
      detail: "tutS2D",
    },
    {
      step: "tutS3",
      detail: "tutS3D",
    },
  ],
  groups: [
    {
      step: "tutG1",
      detail: "tutG1D",
    },
    {
      step: "tutG2",
      detail: "tutG2D",
    },
    {
      step: "tutG3",
      detail: "tutG3D",
    },
  ],
};

export default function TutorialsPage() {
  const { t } = useI18n();
  const [about, setAbout] = useState<AboutSystems>(DEFAULT_ABOUT_SYSTEMS);
  const [activeVideo, setActiveVideo] = useState<{ title: string; url: string } | null>(null);
  const [comingSoonTitle, setComingSoonTitle] = useState<string | null>(null);
  const [guideTab, setGuideTab] = useState<"schedules" | "groups">("schedules");

  useEffect(() => {
    fetchAboutSystems().then(setAbout).catch(() => {});
  }, []);

  const items: Array<{ title: string; desc: string; url: string }> = [
    {
      title: t("tutAttTitle"),
      desc: t("tutAttDesc"),
      url: about.attVideoUrl,
    },
    {
      title: t("tutJoinTitle"),
      desc: t("tutJoinDesc"),
      url: about.joinVideoUrl,
    },
    {
      title: t("tutSchTitle"),
      desc: t("tutSchDesc"),
      url: about.scheduleVideoUrl,
    },
    {
      title: t("tutLeaveTitle"),
      desc: t("tutLeaveDesc"),
      url: about.requestVideoUrl,
    },
    {
      title: t("tutGroupTitle"),
      desc: t("tutGroupDesc"),
      url: about.groupVideoUrl,
    },
    ...parseTutorialEntries(about.promotVideoUrl).map((entry) => ({
      title: entry.title,
      desc: t("tutPromoDesc"),
      url: entry.url,
    })),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {t("tutorials")}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {t("tutSubtitle")}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <GlassCard
            key={item.title}
            interactive
            onClick={() => {
              if (!item.url?.trim()) {
                setComingSoonTitle(item.title);
              } else {
                setActiveVideo({ title: item.title, url: item.url });
              }
            }}
            className="flex flex-col justify-between space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {item.title}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.desc}</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--link)]">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand)] text-white dark:bg-[var(--brand-fill-dark)]">
                <Play className="h-3.5 w-3.5 ml-0.5" />
              </span>
              <span>{item.url?.trim() ? t("watchVideo") : t("comingSoon")}</span>
            </div>
          </GlassCard>
        ))}
      </div>

      {/* Interactive Feature Walkthroughs */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {t("tutWalkthrough")}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {t("tutWalkthroughSub")}
            </p>
          </div>
          <SegmentedControl
            value={guideTab}
            onChange={(v) => setGuideTab(v as "schedules" | "groups")}
            options={[
              { value: "schedules", label: t("tutTabSchedules") },
              { value: "groups", label: t("tutTabGroups") },
            ]}
          />
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {WALKTHROUGHS[guideTab].map((w) => (
            <div
              key={w.step}
              className="rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                {guideTab === "schedules" ? (
                  <CalendarClock className="h-4 w-4 text-[var(--link)]" />
                ) : (
                  <UsersRound className="h-4 w-4 text-[#C6A033]" />
                )}
                <span>{t(w.step)}</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {t(w.detail)}
              </p>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <Link href={guideTab === "schedules" ? "/schedules/shifts" : "/groups"}>
            <AppleButton size="sm" variant="secondary">
              {guideTab === "schedules" ? t("openWeeklyShifts") : t("openGroups")}
            </AppleButton>
          </Link>
        </div>
      </GlassCard>

      <ModalSheet
        open={Boolean(activeVideo)}
        onClose={() => setActiveVideo(null)}
        title={activeVideo?.title}
        maxWidth="max-w-3xl"
      >
        {activeVideo && extractYoutubeEmbed(activeVideo.url) ? (
          <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
            <iframe
              src={extractYoutubeEmbed(activeVideo.url)!}
              className="h-full w-full"
              allowFullScreen
              title={activeVideo.title}
            />
          </div>
        ) : (
          activeVideo && (
            <a
              href={activeVideo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-[var(--link)] underline"
            >
              {t("openUrl", { url: activeVideo.url })}
            </a>
          )
        )}
      </ModalSheet>

      <ModalSheet
        open={Boolean(comingSoonTitle)}
        onClose={() => setComingSoonTitle(null)}
        title={comingSoonTitle ?? t("videoTutorial")}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#C6A033]/15 text-[#C6A033]">
            <Clock className="h-6 w-6" />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("tutComingSoonMsg")}
          </p>
          <AppleButton className="w-full" onClick={() => setComingSoonTitle(null)}>
            {t("gotIt")}
          </AppleButton>
        </div>
      </ModalSheet>
    </div>
  );
}
