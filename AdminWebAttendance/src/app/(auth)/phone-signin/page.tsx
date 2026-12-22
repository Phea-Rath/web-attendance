"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Lock, Phone, Send } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { formatPhoneCambodia } from "@/lib/utils/time";
import { setPendingOtpState } from "@/lib/firebase/otpStore";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleInput } from "@/components/ui/AppleInput";
import { AppleButton } from "@/components/ui/AppleButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

export default function PhoneSignInPage() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useI18n();
  const { sendPhoneOtp, signInWithPhonePassword } = useAuth();

  const [mode, setMode] = useState<"otp" | "password">("otp");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) {
      toast.warning(t("enterPhone"));
      return;
    }
    const formatted = formatPhoneCambodia(phone);
    setLoading(true);
    try {
      if (mode === "password") {
        if (!password) {
          toast.warning(t("pleaseEnterPassword"));
          setLoading(false);
          return;
        }
        await signInWithPhonePassword(formatted, password);
        toast.success(t("welcomeBack"));
        return;
      }

      const confirmation = await sendPhoneOtp(formatted, "recaptcha-phone-signin");
      setPendingOtpState({
        confirmation,
        mode: "signin",
        phone: formatted,
      });
      toast.success(`SMS OTP sent to ${formatted}`);
      router.push(`/verify-otp?mode=signin&phone=${encodeURIComponent(formatted)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const forgotHref = phone.trim()
    ? `/forgot-password-phone?phone=${encodeURIComponent(phone.trim())}`
    : "/forgot-password-phone";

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
            {t("phoneSignInTitle")}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t("phoneSignInSub")}
          </p>
        </div>

        <div className="flex justify-center">
          <SegmentedControl
            value={mode}
            onChange={setMode}
            options={[
              { value: "otp", label: t("smsOtp") },
              { value: "password", label: t("password") },
            ]}
          />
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

          {mode === "password" && (
            <>
              <AppleInput
                label={t("password")}
                type={showPass ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("enterPassword")}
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
              <div className="flex justify-end text-xs">
                <Link href={forgotHref} className="font-medium text-[var(--link)] hover:underline">
                  {t("forgotPassword")}
                </Link>
              </div>
            </>
          )}

          <AppleButton type="submit" size="lg" loading={loading} className="w-full">
            <Send className="h-4 w-4" />
            {mode === "otp" ? t("sendOtpCode") : t("signIn")}
          </AppleButton>
        </form>

        <div id="recaptcha-phone-signin" />
      </GlassCard>
    </div>
  );
}
