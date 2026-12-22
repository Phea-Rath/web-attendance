"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  Crown,
  HelpCircle,
  LogOut,
  MessageSquareHeart,
  Settings,
  Shield,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export default function ProfilePage() {
  const { user, profile, signOut } = useAuth();
  const { activeCompany, activePlanName, daysRemaining, isExpired } = useCompany();
  const { t } = useI18n();
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const displayName =
    profile?.name ?? user?.displayName ?? user?.email?.split("@")[0] ?? t("admin");

  const links = [
    {
      href: "/profile/personal",
      label: t("personalInformation"),
      sub: t("personalInfoSub"),
      icon: User,
    },
    {
      href: "/plan-subscription",
      label: t("planAndSubscription"),
      sub: t("planTierValue", { plan: activePlanName }),
      icon: Crown,
    },
    {
      href: "/settings",
      label: t("settings"),
      sub: t("settingsSub"),
      icon: Settings,
    },
    {
      href: "/feedback",
      label: t("sendFeedback"),
      sub: t("feedbackSub"),
      icon: MessageSquareHeart,
    },
    {
      href: "/support",
      label: t("helpAndSupport"),
      sub: t("supportSub"),
      icon: HelpCircle,
    },
    {
      href: "/privacy-policy",
      label: t("privacyPolicy"),
      sub: t("privacySub"),
      icon: Shield,
    },
    {
      href: "/promote",
      label: t("appShowcase"),
      sub: t("showcaseSub"),
      icon: Sparkles,
    },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <GlassCard padding="lg" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-full ${
              profile?.profileUrl ? "bg-transparent" : "bg-[var(--brand)] text-lg font-bold text-white"
            }`}
          >
            {profile?.profileUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.profileUrl}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              displayName.slice(0, 2).toUpperCase()
            )}
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              {displayName}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {profile?.email ?? profile?.phone ?? t("administrator")}
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <StatusBadge label={activeCompany?.name ?? t("company")} tone="navy" />
              <StatusBadge
                label={isExpired ? t("statusExpired") : `${activePlanName} · ${t("daysShort", { count: daysRemaining })}`}
                tone={isExpired ? "red" : "gold"}
              />
            </div>
          </div>
        </div>
      </GlassCard>

      <GlassCard padding="none" className="divide-y apple-hairline overflow-hidden">
        {links.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center justify-between px-5 py-4 hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--brand)] dark:text-[var(--link-dark)]">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {item.label}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{item.sub}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-secondary)]" />
            </Link>
          );
        })}
      </GlassCard>

      <AppleButton
        variant="danger"
        size="lg"
        className="w-full"
        onClick={() => setConfirmLogoutOpen(true)}
      >
        <LogOut className="h-4 w-4" />
        {t("logout")}
      </AppleButton>

      <ConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={async () => {
          setConfirmLogoutOpen(false);
          await signOut();
        }}
        title={t("logout")}
        message={t("signOutConfirmMsg")}
        confirmLabel={t("logout")}
        cancelLabel={t("cancel")}
        destructive
      />
    </div>
  );
}
