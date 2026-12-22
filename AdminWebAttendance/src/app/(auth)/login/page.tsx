"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useTheme } from "@/providers/ThemeProvider";
import { useToast } from "@/providers/ToastProvider";
import { ApiRejectedError } from "@/lib/api/client";
import { setPendingOtpState } from "@/lib/firebase/otpStore";
import { formatPhoneCambodia } from "@/lib/utils/time";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { GlassCard } from "@/components/ui/GlassCard";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { PrivacyPolicyContent } from "@/components/features/PrivacyPolicyContent";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { lang, toggleLang, t } = useI18n();
  const { darkMode, toggleDarkMode } = useTheme();
  const {
    user,
    emailVerificationPending,
    signInWithEmail,
    signUpWithEmail,
    signInWithPhonePassword,
    signInWithGoogle,
    signInWithApple,
    sendPhoneOtp,
    sendForgotPasswordEmail,
    resendVerificationEmail,
    refreshAuthUser,
    signOut,
  } = useAuth();

  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [accountType, setAccountType] = useState<"email" | "phone">("email");
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [socialLoading, setSocialLoading] = useState<"google" | "apple" | null>(null);

  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [sendingReset, setSendingReset] = useState(false);

  const [slideIdx, setSlideIdx] = useState(0);
  const slides = [1, 2, 3, 4, 5, 6].map((n) => `/assets/${n}.MP4`);
  const nextSlide = () => setSlideIdx((prev) => (prev + 1) % slides.length);

  const showVerifyView =
    emailVerificationPending || (searchParams.get("verify") === "1" && Boolean(user));

  useEffect(() => {
    if (!showVerifyView || !user || user.emailVerified) return;
    const interval = setInterval(() => {
      refreshAuthUser()
        .then((verified) => {
          if (verified) {
            toast.success(t("emailVerifiedWelcome"));
            router.replace("/");
          }
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(interval);
  }, [showVerifyView, user, refreshAuthUser, router, toast, t]);

  const formatErr = (err: unknown): string => {
    if (err instanceof ApiRejectedError) return err.message;
    if (err instanceof Error) return err.message;
    return String(err);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.warning(t("enterEmailOrPhone"));
      return;
    }
    if (authMode === "signup" && !name.trim()) {
      toast.warning(t("enterFullName"));
      return;
    }
    if (password.length < 6) {
      toast.warning(t("passwordMin6"));
      return;
    }
    if (authMode === "signup" && password !== confirmPassword) {
      toast.warning(t("passwordsNoMatch"));
      return;
    }
    if (authMode === "signup" && !agreedPrivacy) {
      toast.warning(t("agreePrivacyCreate"));
      return;
    }

    setSubmitting(true);
    try {
      if (accountType === "email") {
        if (authMode === "signin") {
          await signInWithEmail(identifier, password);
          toast.success(t("welcomeBack"));
        } else {
          await signUpWithEmail(name, identifier, password);
          toast.success(t("createAccount"));
        }
      } else {
        const formatted = formatPhoneCambodia(identifier);
        if (authMode === "signin") {
          await signInWithPhonePassword(formatted, password);
          toast.success(t("welcomeBack"));
        } else {
          const confirmation = await sendPhoneOtp(formatted, "recaptcha-login-container");
          setPendingOtpState({
            confirmation,
            mode: "signup",
            phone: formatted,
            name: name.trim(),
            password,
          });
          toast.info(`Verification code sent to ${formatted}`);
          router.push(`/verify-otp?mode=signup&phone=${encodeURIComponent(formatted)}`);
          return;
        }
      }
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotEmailSend = async () => {
    if (!forgotEmail.trim() || !forgotEmail.includes("@")) {
      toast.warning(t("pleaseEnterValidEmail"));
      return;
    }
    setSendingReset(true);
    try {
      await sendForgotPasswordEmail(forgotEmail);
      toast.success(t("passwordResetEmailSent"));
      setForgotModalOpen(false);
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-6 sm:px-6">
      {/* Top Language / Theme Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden ">
            <Image
              src="/assets/chomnenh-employer.png"
              alt="Chomnenh"
              width={100}
              height={100}
              className="h-full w-full object-contain"
              priority
            />
          </div>
          {/* <span className="text-sm font-bold tracking-widest text-[var(--text-primary)] ">
            CHOMNINH ATTENDANCE
          </span> */}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="glass-panel rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            {lang === "km" ? "🇰🇭 KM" : "🇺🇸 EN"}
          </button>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="glass-panel flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-primary)] cursor-pointer"
            aria-label={t("toggleTheme")}
          >
            {darkMode ? <Sun className="h-4 w-4 text-[#ff9f0a]" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="my-auto grid gap-8 py-8 lg:grid-cols-12 lg:items-center">
        {/* Left Apple Executive Showcase */}
        <div className="hidden lg:col-span-6 lg:flex lg:flex-col lg:gap-6">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border apple-hairline bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[#C6A033]">
            <Sparkles className="h-3.5 w-3.5" />
            <span> CHOMNINH ATTENDANCE</span>
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-[var(--text-primary)] leading-tight">
            {t("loginHeadline")}
          </h1>
          <p className="max-w-lg text-[15px] leading-relaxed text-[var(--text-secondary)]">
            {t("loginTagline")}
          </p>

          <GlassCard padding="sm" className="overflow-hidden">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[var(--brand)]/5">
              <video
                key={slides[slideIdx]}
                src={slides[slideIdx]}
                autoPlay
                muted
                playsInline
                preload="auto"
                onEnded={nextSlide}
                onError={nextSlide}
                aria-label="Chomnenh Showcase"
                className="absolute inset-0 h-full w-full object-contain p-2"
              />
            </div>
            <div className="mt-3 flex items-center justify-center gap-1.5">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === slideIdx
                      ? "w-6 bg-[var(--brand)] dark:bg-[var(--brand-fill-dark)]"
                      : "w-1.5 bg-[var(--text-secondary)]/30"
                  }`}
                />
              ))}
            </div>
          </GlassCard>
        </div>

        {/* Right Auth Glass Card */}
        <div className="mx-auto w-full max-w-md lg:col-span-6">
          <GlassCard padding="lg" className="rounded-3xl">
            {showVerifyView ? (
              <div className="space-y-5 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--link)]/15 text-[var(--link)]">
                  <ShieldCheck className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)]">
                    {t("verifyYourEmail")}
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    {t("verifyEmailSentTo")}{" "}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {user?.email}
                    </span>
                    {t("verifyEmailCheckInbox")}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <AppleButton
                    onClick={async () => {
                      const verified = await refreshAuthUser();
                      if (verified) {
                        toast.success(t("emailVerifiedWelcome"));
                        router.replace("/");
                      } else {
                        toast.warning(t("notVerifiedYet"));
                      }
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {t("iHaveVerified")}
                  </AppleButton>
                  <AppleButton
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await resendVerificationEmail();
                        toast.success(t("verificationResent"));
                      } catch (err) {
                        toast.error(formatErr(err));
                      }
                    }}
                  >
                    <RefreshCw className="h-4 w-4" />
                    {t("resendVerification")}
                  </AppleButton>
                  <AppleButton variant="ghost" onClick={signOut}>
                    {t("useAnotherAccount")}
                  </AppleButton>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="text-center">
                  <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {authMode === "signin" ? t("welcomeBack") : t("createAccount")}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {authMode === "signin" ? t("signInToAccess") : t("registerToContinue")}
                  </p>
                </div>

                <div className="flex justify-center">
                  <SegmentedControl
                    value={accountType}
                    onChange={setAccountType}
                    options={[
                      { value: "email", label: t("email") },
                      { value: "phone", label: t("phone") },
                    ]}
                  />
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {authMode === "signup" && (
                    <AppleInput
                      label={t("fullName")}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t("enterFullName")}
                      leftIcon={<User className="h-4 w-4" />}
                    />
                  )}

                  <AppleInput
                    label={accountType === "email" ? t("email") : t("phone")}
                    type={accountType === "email" ? "email" : "tel"}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      accountType === "email" ? "admin@company.com" : "012 345 678"
                    }
                    leftIcon={
                      accountType === "email" ? (
                        <Mail className="h-4 w-4" />
                      ) : (
                        <Phone className="h-4 w-4" />
                      )
                    }
                  />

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
                        {showPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    }
                  />

                  {authMode === "signup" && (
                    <>
                      <AppleInput
                        label={t("confirmPassword")}
                        type={showConfirmPass ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={t("enterPassword")}
                        leftIcon={<Lock className="h-4 w-4" />}
                        rightSlot={
                          <button
                            type="button"
                            onClick={() => setShowConfirmPass((p) => !p)}
                            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {showConfirmPass ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        }
                      />

                      <label className="flex items-start gap-2.5 rounded-xl border apple-hairline bg-[var(--bg-subtle)] px-3 py-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={agreedPrivacy}
                          onChange={(e) => setAgreedPrivacy(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[var(--brand)] cursor-pointer"
                        />
                        <span>
                          {t("iAgreeToThe")}{" "}
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.preventDefault();
                              ev.stopPropagation();
                              setPrivacyModalOpen(true);
                            }}
                            className="font-semibold text-[var(--link)] underline cursor-pointer"
                          >
                            {t("privacyPolicy")}
                          </button>
                        </span>
                      </label>
                    </>
                  )}

                  {authMode === "signin" && (
                    <div className="flex items-center justify-between text-xs">
                      <Link
                        href="/phone-signin"
                        className="font-medium text-[var(--link)] hover:underline"
                      >
                        SMS OTP {t("signIn")}
                      </Link>
                      {accountType === "email" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(identifier.includes("@") ? identifier : "");
                            setForgotModalOpen(true);
                          }}
                          className="font-medium text-[var(--link)] hover:underline cursor-pointer"
                        >
                          {t("forgotPassword")}
                        </button>
                      ) : (
                        <Link
                          href="/forgot-password-phone"
                          className="font-medium text-[var(--link)] hover:underline"
                        >
                          {t("forgotPassword")}
                        </Link>
                      )}
                    </div>
                  )}

                  <AppleButton
                    type="submit"
                    size="lg"
                    loading={submitting}
                    className="w-full"
                  >
                    {authMode === "signin" ? t("signIn") : t("createAccount")}
                  </AppleButton>
                </form>

                {/* Social Sign In Divider */}
                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t apple-hairline" />
                  <span className="px-3 text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                    {t("orDivider")}
                  </span>
                  <div className="flex-1 border-t apple-hairline" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <AppleButton
                    variant="secondary"
                    loading={socialLoading === "google"}
                    onClick={async () => {
                      if (authMode === "signup" && !agreedPrivacy) {
                        toast.warning(t("agreePrivacySignup"));
                        return;
                      }
                      setSocialLoading("google");
                      try {
                        await signInWithGoogle();
                      } catch (err) {
                        toast.error(formatErr(err));
                      } finally {
                        setSocialLoading(null);
                      }
                    }}
                  >
                    <Image src="/assets/google.png" alt="Google" width={16} height={16} />
                    <span>Google</span>
                  </AppleButton>

                  <AppleButton
                    variant="secondary"
                    loading={socialLoading === "apple"}
                    onClick={async () => {
                      if (authMode === "signup" && !agreedPrivacy) {
                        toast.warning(t("agreePrivacySignup"));
                        return;
                      }
                      setSocialLoading("apple");
                      try {
                        await signInWithApple();
                      } catch (err) {
                        toast.error(formatErr(err));
                      } finally {
                        setSocialLoading(null);
                      }
                    }}
                  >
                    <Image
                      src="/assets/apple.png"
                      alt="Apple"
                      width={16}
                      height={16}
                      className="dark:invert"
                    />
                    <span>Apple</span>
                  </AppleButton>
                </div>

                <p className="text-center text-xs text-[var(--text-secondary)]">
                  {authMode === "signin" ? t("dontHaveAccount") : t("alreadyHaveAccount")}{" "}
                  <button
                    type="button"
                    onClick={() =>
                      setAuthMode((p) => (p === "signin" ? "signup" : "signin"))
                    }
                    className="font-semibold text-[var(--brand)] hover:underline dark:text-[var(--link-dark)] cursor-pointer"
                  >
                    {authMode === "signin" ? t("signUp") : t("signIn")}
                  </button>
                </p>
              </div>
            )}
          </GlassCard>
        </div>
      </div>

      <div id="recaptcha-login-container" />

      <ModalSheet
        open={forgotModalOpen}
        onClose={() => setForgotModalOpen(false)}
        title={t("forgotPassword")}
        subtitle={t("pleaseEnterValidEmail")}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setForgotModalOpen(false)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton loading={sendingReset} onClick={handleForgotEmailSend}>
              {t("sendResetLink")}
            </AppleButton>
          </>
        }
      >
        <AppleInput
          type="email"
          label={t("email")}
          value={forgotEmail}
          onChange={(e) => setForgotEmail(e.target.value)}
          placeholder="admin@company.com"
          leftIcon={<Mail className="h-4 w-4" />}
        />
      </ModalSheet>

      <ModalSheet
        open={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
        title={t("privacyPolicy")}
        subtitle={t("legalPrivacyNotice")}
        maxWidth="max-w-3xl"
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setPrivacyModalOpen(false)}>
              {t("close")}
            </AppleButton>
            {authMode === "signup" && (
              <AppleButton
                onClick={() => {
                  setAgreedPrivacy(true);
                  setPrivacyModalOpen(false);
                }}
              >
                {t("agreeContinue")}
              </AppleButton>
            )}
          </>
        }
      >
        <PrivacyPolicyContent embedded />
      </ModalSheet>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <ChomnenhLoader size="sm" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
