"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { sendEmailVerification } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/config";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { ApiRejectedError, callFunction } from "@/lib/api/client";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";

export default function ChangeEmailPage() {
  const router = useRouter();
  const toast = useToast();
  const { user, refreshAuthUser } = useAuth();
  const { lang, t } = useI18n();

  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (!newEmail.includes("@") || !currentPassword) {
      toast.warning(t("enterEmailAndPassword"));
      return;
    }
    setSaving(true);
    try {
      await callFunction("updateUserEmailAdmin", {
        body: {
          uid: user.uid,
          user_id: user.uid,
          newEmail: newEmail.trim(),
          currentPassword,
        },
        lang,
      });
      await updateDoc(doc(db, "profiles", user.uid), {
        email: newEmail.trim(),
      }).catch(() => {});
      await refreshAuthUser();
      if (auth.currentUser && !auth.currentUser.emailVerified) {
        await sendEmailVerification(auth.currentUser).catch(() => {});
      }
      toast.success(t("emailUpdated"));
      router.push("/settings");
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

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
            {t("changeEmailAddress")}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t("currentEmailMsg", { email: user?.email ?? t("noEmailBound") })}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <AppleInput
            label={t("newEmailAddress")}
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="new-admin@company.com"
            leftIcon={<Mail className="h-4 w-4" />}
          />
          <div className="relative">
            <AppleInput
              label={t("currentPassword")}
              type={showPassword ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="pr-10"
              leftIcon={<Lock className="h-4 w-4" />}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-[34px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label={showPassword ? t("hidePassword") : t("showPassword")}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <AppleButton type="submit" size="lg" className="w-full" loading={saving}>
            <CheckCircle2 className="h-4 w-4" />
            {t("updateEmail")}
          </AppleButton>
        </form>
      </GlassCard>
    </div>
  );
}
