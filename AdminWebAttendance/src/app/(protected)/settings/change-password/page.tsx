"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { ApiRejectedError, callFunction } from "@/lib/api/client";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";

export default function ChangePasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const { user, profile } = useAuth();
  const { lang, t } = useI18n();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (!currentPassword.trim()) {
      toast.warning(t("enterCurrentPasswordMsg"));
      return;
    }
    if (newPassword.length < 6) {
      toast.warning(t("newPasswordMin6"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.warning(t("newPasswordsNoMatch"));
      return;
    }

    setSaving(true);
    try {
      const email = user.email ?? profile?.email;
      if (email) {
        await callFunction("changeEmailPasswordAdmin", {
          body: {
            email,
            currentPassword,
            newPassword,
            uid: user.uid,
            user_id: user.uid,
          },
          lang,
        });
      } else if (user.phoneNumber || profile?.phone) {
        await callFunction("resetPhonePasswordAdmin", {
          body: {
            phoneNumber: user.phoneNumber ?? profile?.phone,
            currentPassword,
            newPassword,
            uid: user.uid,
            user_id: user.uid,
          },
          lang,
        });
      } else {
        throw new Error("No email or phone bound to this account.");
      }

      toast.success(t("passwordUpdated"));
      router.push("/settings");
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const renderEyeToggle = (shown: boolean, toggle: () => void) => (
    <button
      type="button"
      onClick={toggle}
      className="absolute right-3 top-[34px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      aria-label={shown ? t("hidePassword") : t("showPassword")}
    >
      {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  return (
    <div className="mx-auto max-w-md space-y-6">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("backToPage", { page: t("settings") })}
      </Link>

      <GlassCard padding="lg" className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {t("changePassword")}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t("strongPasswordHint")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <AppleInput
              label={t("currentPassword")}
              type={showCurrent ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="pr-10"
              leftIcon={<Lock className="h-4 w-4" />}
            />
            {renderEyeToggle(showCurrent, () => setShowCurrent((p) => !p))}
          </div>
          <div className="relative">
            <AppleInput
              label={t("newPassword")}
              type={showNew ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              className="pr-10"
              leftIcon={<KeyRound className="h-4 w-4" />}
            />
            {renderEyeToggle(showNew, () => setShowNew((p) => !p))}
          </div>
          <div className="relative">
            <AppleInput
              label={t("confirmNewPassword")}
              type={showConfirm ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="pr-10"
              leftIcon={<KeyRound className="h-4 w-4" />}
            />
            {renderEyeToggle(showConfirm, () => setShowConfirm((p) => !p))}
          </div>

          <AppleButton type="submit" size="lg" className="w-full" loading={saving}>
            {t("updatePassword")}
          </AppleButton>
        </form>
      </GlassCard>
    </div>
  );
}
