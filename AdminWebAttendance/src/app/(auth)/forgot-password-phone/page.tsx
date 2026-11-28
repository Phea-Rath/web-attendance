"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Phone } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { formatPhoneCambodia } from "@/lib/utils/time";
import { setPendingOtpState } from "@/lib/firebase/otpStore";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleInput } from "@/components/ui/AppleInput";
import { AppleButton } from "@/components/ui/AppleButton";

function ForgotPasswordPhoneContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { t } = useI18n();
  const { sendPhoneOtp } = useAuth();

  const [phone, setPhone] = useState(
    () => searchParams.get("phoneNumber") ?? searchParams.get("phone") ?? "",
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim() || newPassword.length < 6) {
      toast.warning(t("enterPhoneNewPass"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.warning(t("passwordsNoMatch"));
      return;
    }
    const formatted = formatPhoneCambodia(phone);
    setLoading(true);
    try {
      const confirmation = await sendPhoneOtp(formatted, "recaptcha-forgot-phone");
      setPendingOtpState({
        confirmation,
        mode: "reset",
        phone: formatted,
        password: newPassword,
      });
      toast.success(`Verification code sent to ${formatted}`);
      router.push(`/verify-otp?mode=reset&phone=${encodeURIComponent(formatted)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <GlassCard padding="lg" className="w-full max-w-md rounded-3xl space-y-5">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToPage", { page: t("signIn") })}
        </Link>

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("forgotPasswordPhone")}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t("forgotPhoneSub")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <AppleInput
            label={t("phone")}
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="012 345 678"
            leftIcon={<Phone className="h-4 w-4" />}
          />
          <AppleInput
            label={t("newPassword")}
            type={showPass ? "text" : "password"}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="••••••••"
            leftIcon={<Lock className="h-4 w-4" />}
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPass((p) => !p)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />
          <AppleInput
            label={t("confirmPassword")}
            type={showPass ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            leftIcon={<Lock className="h-4 w-4" />}
          />
          <AppleButton type="submit" size="lg" loading={loading} className="w-full">
            <KeyRound className="h-4 w-4" />
            {t("sendVerificationOtp")}
          </AppleButton>
        </form>

        <div id="recaptcha-forgot-phone" />
      </GlassCard>
    </div>
  );
}

export default function ForgotPasswordPhonePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      }
    >
      <ForgotPasswordPhoneContent />
    </Suspense>
  );
}
