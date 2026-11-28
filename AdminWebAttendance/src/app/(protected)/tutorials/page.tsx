"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Clock, Play, UsersRound } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { fetchAboutSystems } from "@/lib/firebase/repositories/plan";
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

const WALKTHROUGHS = {
  schedules: [
    {
      step: "1. Create Reusable Time Slots",
      detail: "Open Schedules → Time Slots to define standard shifts (e.g. 08:00–12:00, 13:00–17:00, or overnight 22:00–06:00).",
    },
    {
      step: "2. Assign Employees & Branches",
      detail: "In Weekly Shift Assignment, select a branch per shift and assign slots across Mon–Sun. Overnight shifts and overlaps are checked automatically.",
    },
    {
      step: "3. Copy Templates Across Staff",
      detail: "Use Copy from Employee to replicate an existing staff member's full weekly schedule to new hires in one click.",
    },
  ],
  groups: [
    {
      step: "1. Create a Group or Event",
      detail: "Open Groups → New Group to set up Event, Overtime, or Field Work tracking with a date window and approved members.",
    },
    {
      step: "2. Configure & Print Group QR",
      detail: "Open Group QR Poster to toggle late/early-out reason prompts or rating collection, then download or share the PNG poster.",
    },
    {
      step: "3. Admin Check-In & Matrix Export",
      detail: "Record batch In/Out/Full Day punches directly from Group Check-In and export a multi-day Attendance Matrix Excel sheet.",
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
      title: "Attendance & QR Check-In",
      desc: "Set up branches, company QR posters, and monitor daily scans.",
      url: about.attVideoUrl,
    },
    {
      title: "Employee Join Approvals",
      desc: "Invite employees via company QR and approve seat requests.",
      url: about.joinVideoUrl,
    },
    {
      title: "Schedules & Time Slots",
      desc: "Build reusable time slots and assign weekly staff schedules.",
      url: about.scheduleVideoUrl,
    },
    {
      title: "Leave, Overtime & Reasons",
      desc: "Review leave/overtime approvals and employee attendance reasons.",
      url: about.requestVideoUrl,
    },
    {
      title: "Groups & Event Check-In",
      desc: "Run overtime teams, field work, or events with custom group QRs.",
      url: about.groupVideoUrl,
    },
    ...Object.entries(about.promotVideoUrl ?? {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([title, url]) => ({
        title,
        desc: "Chomnenh platform feature guide",
        url,
      })),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {t("tutorials")}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Step-by-step video guides and interactive walkthroughs for Chomnenh Attendance.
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
            <div className="flex items-center gap-2 text-xs font-semibold text-[#007aff]">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1A2B4C] text-white dark:bg-[#0a84ff]">
                <Play className="h-3.5 w-3.5 ml-0.5" />
              </span>
              <span>{item.url?.trim() ? "Watch Video" : "Coming Soon"}</span>
            </div>
          </GlassCard>
        ))}
      </div>

      {/* Interactive Feature Walkthroughs */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Interactive Setup Walkthrough
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Quick workflow checklist for core HR modules.
            </p>
          </div>
          <SegmentedControl
            value={guideTab}
            onChange={(v) => setGuideTab(v as "schedules" | "groups")}
            options={[
              { value: "schedules", label: "Schedules Setup" },
              { value: "groups", label: "Groups & Events" },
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
                  <CalendarClock className="h-4 w-4 text-[#007aff]" />
                ) : (
                  <UsersRound className="h-4 w-4 text-[#C6A033]" />
                )}
                <span>{w.step}</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {w.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <Link href={guideTab === "schedules" ? "/schedules/shifts" : "/groups"}>
            <AppleButton size="sm" variant="secondary">
              Open {guideTab === "schedules" ? "Weekly Shifts" : "Groups"}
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
              className="text-sm font-semibold text-[#007aff] underline"
            >
              Open {activeVideo.url}
            </a>
          )
        )}
      </ModalSheet>

      <ModalSheet
        open={Boolean(comingSoonTitle)}
        onClose={() => setComingSoonTitle(null)}
        title={comingSoonTitle ?? "Video Tutorial"}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#C6A033]/15 text-[#C6A033]">
            <Clock className="h-6 w-6" />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            This video tutorial is being prepared and will be available soon.
          </p>
          <AppleButton className="w-full" onClick={() => setComingSoonTitle(null)}>
            Got It
          </AppleButton>
        </div>
      </ModalSheet>
    </div>
  );
}
