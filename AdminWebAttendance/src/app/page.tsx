"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";

export default function HomeSplashPage() {
  const router = useRouter();
  const { user, loading: authLoading, emailVerificationPending } = useAuth();
  const { loadingCompanies, isExpired, companies } = useCompany();
  const { t } = useI18n();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (emailVerificationPending) {
      router.replace("/login?verify=1");
      return;
    }
    if (loadingCompanies) return;
    if (companies.length === 0) {
      router.replace("/companies");
      return;
    }
    if (isExpired) {
      router.replace("/promote");
      return;
    }
    router.replace("/dashboard");
  }, [authLoading, user, emailVerificationPending, loadingCompanies, companies.length, isExpired, router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-6">
      <div className="glass-panel flex flex-col items-center gap-5 rounded-3xl px-10 py-10 text-center">
        <div className="relative h-16 w-16 overflow-hidden rounded-2xl bg-transparent shadow-md">
          <Image
            src="/assets/logo-hr.png"
            alt="Chomnenh Attendance"
            width={64}
            height={64}
            className="h-full w-full object-cover"
            priority
          />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {t("appName")}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t("preparingWorkspace")}
          </p>
        </div>
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033] dark:border-white/25 dark:border-t-[#d4af37]" />
      </div>
    </main>
  );
}
