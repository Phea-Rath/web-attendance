"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Timestamp, doc, updateDoc } from "firebase/firestore";
import {
  Bell,
  ChevronRight,
  Globe,
  HelpCircle,
  KeyRound,
  LogOut,
  Mail,
  MessageSquareHeart,
  Moon,
  Palette,
  Shield,
  ShieldAlert,
  Trophy,
  UserX,
} from "lucide-react";
import { db } from "@/lib/firebase/config";
import { useAuth } from "@/providers/AuthProvider";
import { useTheme } from "@/providers/ThemeProvider";
import { ThemeStylePicker } from "@/components/features/ThemeStylePicker";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export default function SettingsPage() {
  const toast = useToast();
  const { user, settings, updateSettings, signOut } = useAuth();
  const { darkMode, setDarkMode } = useTheme();
  const { lang, setLang, t } = useI18n();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disabling, setDisabling] = useState(false);

  const handleDisableAccount = async () => {
    if (!user?.uid) return;
    setDisabling(true);
    try {
      await updateDoc(doc(db, "profiles", user.uid), {
        is_active: false,
        updated_at: Timestamp.now(),
      });
      toast.success(t("accountDisabledSigningOut"));
      await signOut();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      setDisabling(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {t("settings")}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {t("settingsSubtitle")}
        </p>
      </div>

      {/* Preferences Card */}
      <GlassCard padding="none" className="divide-y apple-hairline overflow-hidden">
        <div className="px-5 py-4">
          <div className="flex items-center gap-3">
            <Palette className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <p id="theme-style-label" className="text-sm font-semibold text-[var(--text-primary)]">
                {t("themeStyle")}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">{t("themeStyleSub")}</p>
            </div>
          </div>
          <ThemeStylePicker labelledBy="theme-style-label" className="mt-4 sm:pl-7" />
        </div>

        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Moon className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t("darkMode")}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {t("appearanceSub")}
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={darkMode}
            onChange={(e) => setDarkMode(e.target.checked)}
            className="h-5 w-5 accent-[var(--brand)]"
          />
        </div>

        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Globe className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t("language")}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {t("languageSub")}
              </p>
            </div>
          </div>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as "en" | "km")}
            className="rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold"
          >
            <option value="en">English (EN)</option>
            <option value="km">ខ្មែរ (KM)</option>
          </select>
        </div>

        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Bell className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t("notifications")}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {t("notificationsSub")}
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings?.notificationEnabled ?? true}
            onChange={(e) =>
              updateSettings({ notificationEnabled: e.target.checked })
            }
            className="h-5 w-5 accent-[var(--brand)]"
          />
        </div>

        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Trophy className="h-4 w-4 text-[#C6A033]" />
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t("topEmployees")}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {t("topEmployeesSub")}
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings?.topEmployeeEnabled ?? true}
            onChange={(e) =>
              updateSettings({ topEmployeeEnabled: e.target.checked })
            }
            className="h-5 w-5 accent-[var(--brand)]"
          />
        </div>
      </GlassCard>

      {/* Account & Security Links */}
      <GlassCard padding="none" className="divide-y apple-hairline overflow-hidden">
        {[
          {
            href: "/settings/change-email",
            label: t("changeEmailAddress"),
            icon: Mail,
          },
          {
            href: "/settings/change-password",
            label: t("changePassword"),
            icon: KeyRound,
          },
          {
            href: "/login-devices",
            label: t("loginDevices"),
            icon: ShieldAlert,
          },
          {
            href: "/tutorials",
            label: t("tutorials"),
            icon: HelpCircle,
          },
          {
            href: "/feedback",
            label: t("sendFeedback"),
            icon: MessageSquareHeart,
          },
          {
            href: "/support",
            label: t("helpAndSupport"),
            icon: HelpCircle,
          },
          {
            href: "/privacy-policy",
            label: t("privacyPolicy"),
            icon: Shield,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center justify-between px-5 py-3.5 hover:bg-[var(--bg-subtle)]"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-[var(--text-primary)]">
                <Icon className="h-4 w-4 text-[var(--text-secondary)]" />
                {item.label}
              </span>
              <ChevronRight className="h-4 w-4 text-[var(--text-secondary)]" />
            </Link>
          );
        })}
      </GlassCard>

      <div className="grid gap-3 sm:grid-cols-2">
        <AppleButton
          variant="secondary"
          size="lg"
          className="w-full"
          onClick={() => setLogoutOpen(true)}
        >
          <LogOut className="h-4 w-4" />
          {t("signOut")}
        </AppleButton>
        <AppleButton
          variant="danger"
          size="lg"
          className="w-full"
          onClick={() => setDisableOpen(true)}
        >
          <UserX className="h-4 w-4" />
          {t("disableAccount")}
        </AppleButton>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => void signOut()}
        title={t("signOutTitle")}
        message={t("signOutAdminMsg")}
        confirmLabel={t("signOut")}
        destructive
      />

      <ConfirmDialog
        open={disableOpen}
        onClose={() => setDisableOpen(false)}
        onConfirm={handleDisableAccount}
        loading={disabling}
        title={t("disableAccountTitle")}
        message={t("disableAccountMsg")}
        confirmLabel={t("disableAccount")}
        destructive
      />
    </div>
  );
}
