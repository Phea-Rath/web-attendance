"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  HelpCircle,
  KeyRound,
  LogOut,
  Play,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { fetchAboutSystems } from "@/lib/firebase/repositories/plan";
import { parseTutorialEntries } from "@/lib/utils/tutorials";
import { DEFAULT_ABOUT_SYSTEMS, type AboutSystems } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

// title / description are message keys.
const SHOWCASE_SLIDES = [
  {
    image: "/assets/Group 6.png",
    title: "promoS1T",
    description: "promoS1D",
  },
  {
    image: "/assets/Group 7.png",
    title: "promoS2T",
    description: "promoS2D",
  },
  {
    image: "/assets/Group 8.png",
    title: "promoS3T",
    description: "promoS3D",
  },
  {
    image: "/assets/Group 9.png",
    title: "promoS4T",
    description: "promoS4D",
  },
  {
    image: "/assets/Group 10.png",
    title: "promoS5T",
    description: "promoS5D",
  },
];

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

export default function PromotePage() {
  const { signOut } = useAuth();
  const { t } = useI18n();
  const { isExpired, activePlanName, daysRemaining } = useCompany();
  const [slideIdx, setSlideIdx] = useState(0);
  const [about, setAbout] = useState<AboutSystems>(DEFAULT_ABOUT_SYSTEMS);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);

  useEffect(() => {
    fetchAboutSystems().then(setAbout).catch(() => {});
  }, []);

  const current = SHOWCASE_SLIDES[slideIdx];
  const tutorialEntries = parseTutorialEntries(about.promotVideoUrl);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#C6A033]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t("appShowcase")}</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("platformName")}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isExpired ? (
            <StatusBadge label={t("subscriptionExpired")} tone="red" />
          ) : (
            <StatusBadge
              label={`${activePlanName} · ${daysRemaining} ${t("daysLeft")}`}
              tone="green"
            />
          )}
          <Link href="/support">
            <AppleButton variant="secondary" size="sm">
              <HelpCircle className="h-4 w-4" />
              {t("helpAndSupport")}
            </AppleButton>
          </Link>
          <AppleButton variant="danger" size="sm" onClick={() => setLogoutOpen(true)}>
            <LogOut className="h-4 w-4" />
            {t("signOut")}
          </AppleButton>
          <Link href="/dashboard">
            <AppleButton variant="secondary">
              {t("dashboard")}
              <ArrowRight className="h-4 w-4" />
            </AppleButton>
          </Link>
        </div>
      </div>

      {/* Hero Carousel Card */}
      <GlassCard padding="lg" className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6 space-y-5">
          <span className="inline-flex rounded-full bg-[var(--brand)]/10 px-3 py-1 text-xs font-semibold text-[var(--brand)] dark:bg-white/10 dark:text-white">
            0{slideIdx + 1} / 0{SHOWCASE_SLIDES.length}
          </span>
          <h2 className="text-2xl font-bold text-[var(--text-primary)]">
            {t(current.title)}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {t(current.description)}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            {[
              t("featMultiBranch"),
              t("featRealtimeQr"),
              t("featBilingual"),
              t("featExcel"),
            ].map((feat) => (
              <div key={feat} className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <CheckCircle2 className="h-4 w-4 text-[#34c759] shrink-0" />
                <span>{feat}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link href="/token-active">
              <AppleButton variant="gold">
                <KeyRound className="h-4 w-4" />
                {t("activateToken")}
              </AppleButton>
            </Link>
            <Link href="/plan-subscription">
              <AppleButton variant="primary">
                <CreditCard className="h-4 w-4" />
                {t("planAndSubscription")}
              </AppleButton>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border apple-hairline bg-[var(--bg-subtle)]">
            <Image
              src={current.image}
              alt={current.title}
              fill
              className="object-contain p-4"
            />
          </div>
          <div className="flex items-center justify-between">
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() =>
                setSlideIdx((prev) => (prev - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length)
              }
            >
              <ChevronLeft className="h-4 w-4" />
            </AppleButton>
            <div className="flex gap-1.5">
              {SHOWCASE_SLIDES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    i === slideIdx
                      ? "w-6 bg-[var(--brand)] dark:bg-[var(--brand-fill-dark)]"
                      : "w-2 bg-[var(--text-secondary)]/30"
                  }`}
                />
              ))}
            </div>
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() => setSlideIdx((prev) => (prev + 1) % SHOWCASE_SLIDES.length)}
            >
              <ChevronRight className="h-4 w-4" />
            </AppleButton>
          </div>
        </div>
      </GlassCard>

      {/* Video Guides Section */}
      {tutorialEntries.length > 0 && (
        <GlassCard>
          <h3 className="text-base font-semibold text-[var(--text-primary)] mb-3">
            {t("tutorials")}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tutorialEntries.map((entry) => (
              <button
                key={entry.rawKey}
                type="button"
                onClick={() => setVideoUrl(entry.url)}
                className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-4 text-left hover:bg-black/[0.06] dark:hover:bg-white/10 cursor-pointer"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {entry.title}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{t("watchVideoGuide")}</p>
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand)] text-white dark:bg-[var(--brand-fill-dark)]">
                  <Play className="h-4 w-4 ml-0.5" />
                </div>
              </button>
            ))}
          </div>
        </GlassCard>
      )}

      <ModalSheet
        open={Boolean(videoUrl)}
        onClose={() => setVideoUrl(null)}
        title={t("videoTutorial")}
        maxWidth="max-w-3xl"
      >
        {videoUrl && extractYoutubeEmbed(videoUrl) ? (
          <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
            <iframe
              src={extractYoutubeEmbed(videoUrl)!}
              className="h-full w-full"
              allowFullScreen
              title="Chomnenh Tutorial"
            />
          </div>
        ) : (
          <div className="py-6 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {t("openVideoExternally")}
            </p>
            {videoUrl && (
              <a
                href={videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-sm font-semibold text-[var(--link)] underline"
              >
                {videoUrl}
              </a>
            )}
          </div>
        )}
      </ModalSheet>
      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => void signOut()}
        title={t("signOutTitle")}
        message={t("signOutMsg")}
        confirmLabel={t("signOut")}
        destructive
      />
    </div>
  );
}
