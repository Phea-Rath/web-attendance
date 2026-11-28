"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PlayCircle,
  Send,
} from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { fetchAboutSystems } from "@/lib/firebase/repositories/plan";
import { DEFAULT_ABOUT_SYSTEMS, type AboutSystems } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";

export default function SupportPage() {
  const { t } = useI18n();
  const [about, setAbout] = useState<AboutSystems>(DEFAULT_ABOUT_SYSTEMS);

  useEffect(() => {
    fetchAboutSystems().then(setAbout).catch(() => {});
  }, []);

  const cards = [
    {
      label: "Telegram Support",
      value: "@chomnenh_support",
      href: about.telegram,
      icon: Send,
      color: "text-[#007aff]",
    },
    {
      label: "Primary Hotline",
      value: about.primaryPhone,
      href: `tel:${about.primaryPhone}`,
      icon: Phone,
      color: "text-[#34c759]",
    },
    {
      label: "Secondary Hotline",
      value: about.secondPhone,
      href: `tel:${about.secondPhone}`,
      icon: Phone,
      color: "text-[#34c759]",
    },
    {
      label: "Support Email",
      value: about.email.replace("mailto:", ""),
      href: about.email.startsWith("mailto:") ? about.email : `mailto:${about.email}`,
      icon: Mail,
      color: "text-[#ff9f0a]",
    },
    {
      label: "Facebook Page",
      value: "Chomnenh Official",
      href: about.facebook,
      icon: MessageCircle,
      color: "text-[#007aff]",
    },
    {
      label: "Office Location",
      value: "Open Google Maps",
      href: about.location,
      icon: MapPin,
      color: "text-[#ff3b30]",
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("helpAndSupport")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Direct assistance, hotline numbers, and video walkthroughs from Chomnenh.
          </p>
        </div>
        <Link href="/tutorials">
          <AppleButton variant="gold" size="sm">
            <PlayCircle className="h-4 w-4" />
            {t("tutorials")}
          </AppleButton>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <a
              key={c.label}
              href={c.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              <GlassCard interactive className="h-full space-y-2">
                <div className="flex items-center justify-between">
                  <Icon className={`h-5 w-5 ${c.color}`} />
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                </div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {c.label}
                </p>
                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {c.value}
                </p>
              </GlassCard>
            </a>
          );
        })}
      </div>
    </div>
  );
}
