"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, RefreshCw } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useToast } from "@/providers/ToastProvider";
import { useI18n } from "@/providers/I18nProvider";
import { getPendingOtpState, setPendingOtpState } from "@/lib/firebase/otpStore";
import { ApiRejectedError } from "@/lib/api/client";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

function VerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { t } = useI18n();
  const { sendPhoneOtp, verifyPhoneOtpSignIn, registerPhoneAccount, resetPhonePassword } =
    useAuth();

  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const phone = searchParams.get("phone") ?? getPendingOtpState()?.phone ?? "";
  const mode = (searchParams.get("mode") ?? getPendingOtpState()?.mode ?? "signin") as
    | "signin"
    | "signup"
    | "reset";

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const code = digits.join("");

  const handleDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[idx] = "";
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split("");
      setDigits((prev) => {
        const next = [...prev];
        chars.forEach((ch, offset) => {
          if (idx + offset < 6) next[idx + offset] = ch;
        });
        return next;
      });
      const focusIdx = Math.min(5, idx + chars.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[idx] = clean;
      return next;
    });
    if (idx < 5) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (!phone || countdown > 0) return;
    setResending(true);
    try {
      const prev = getPendingOtpState();
      const confirmation = await sendPhoneOtp(phone, "recaptcha-verify-otp");
      setPendingOtpState({
        confirmation,
        mode,
        phone,
        name: prev?.name,
        password: prev?.password,
      });
      setCountdown(60);
      toast.success(`New SMS code sent to ${phone}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setResending(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const pending = getPendingOtpState();
    if (!pending) {
      toast.error(t("otpExpired"));
      return;
    }
    if (code.length < 6) {
      toast.warning(t("enter6Digit"));
      return;
    }

    setSubmitting(true);
    try {
      if (pending.mode === "signup") {
        await registerPhoneAccount(
          pending.confirmation,
          code,
          pending.name ?? "Admin User",
          pending.password ?? "",
          pending.phone,
        );
        toast.success(t("phoneRegistered"));
      } else if (pending.mode === "reset") {
        await resetPhonePassword(
          pending.confirmation,
          code,
          pending.password ?? "",
          pending.phone,
        );
        toast.success(t("passwordUpdatedSignIn"));
        setPendingOtpState(null);
        router.replace("/login");
        return;
      } else {
        await verifyPhoneOtpSignIn(pending.confirmation, code);
        toast.success(t("signedInSuccess"));
      }
      setPendingOtpState(null);
      router.replace("/");
    } catch (err) {
      const msg =
        err instanceof ApiRejectedError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <GlassCard padding="lg" className="w-full max-w-md rounded-3xl space-y-5">
        <Link
          href={mode === "reset" ? "/forgot-password-phone" : "/login"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("back")}
        </Link>

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("verifyOtpCode")}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t("otpSentTo")}{" "}
            <span className="font-semibold text-[var(--text-primary)]">{phone || t("yourPhone")}</span>.
          </p>
        </div>

        <form onSubmit={handleVerify} className="space-y-5">
          <div className="grid grid-cols-6 gap-2">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                aria-label={`OTP digit ${idx + 1}`}
                className="h-12 w-full rounded-2xl border apple-hairline bg-[var(--bg-elevated)] text-center text-lg font-bold tabular-nums text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/30 dark:focus:ring-[var(--brand-fill-dark)]/40"
              />
            ))}
          </div>

          <AppleButton type="submit" size="lg" loading={submitting} className="w-full">
            <CheckCircle2 className="h-4 w-4" />
            {t("confirmVerification")}
          </AppleButton>
        </form>

        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>{t("didntReceiveSms")}</span>
          <button
            type="button"
            disabled={countdown > 0 || resending || !phone}
            onClick={handleResend}
            className="inline-flex items-center gap-1 font-semibold text-[var(--link)] disabled:opacity-50 dark:text-[var(--link-dark)] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
            {countdown > 0 ? t("resendInSec", { sec: countdown }) : t("resendCode")}
          </button>
        </div>

        <div id="recaptcha-verify-otp" />
      </GlassCard>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <ChomnenhLoader size="sm" />
        </div>
      }
    >
      <VerifyOtpContent />
    </Suspense>
  );
}
