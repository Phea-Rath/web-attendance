"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Crown,
  GitBranch,
  HelpCircle,
  KeyRound,
  LogOut,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { activateSubscriptionTokenCF } from "@/lib/firebase/repositories/plan";
import { ApiRejectedError } from "@/lib/api/client";
import { formatDateDisplay } from "@/lib/utils/time";
import {
  getDaysRemaining,
  getSubscriptionEndDate,
  isSubscriptionExpired,
  resolvePlanName,
} from "@/lib/domain/subscription";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { AppleButton } from "@/components/ui/AppleButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export default function TokenActivePage() {
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useAuth();
  const { lang, t } = useI18n();
  const {
    companies,
    activeCompany,
    selectCompany,
    subscriptions,
    combinedSubscription,
    activePlanName,
    userLimit,
    branchLimit,
    daysRemaining,
    isExpired,
  } = useCompany();

  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany?.id) {
      toast.warning(t("selectCompanyFirst"));
      return;
    }
    if (!token.trim()) {
      toast.warning(t("enterActivationToken"));
      return;
    }

    setSubmitting(true);
    try {
      await activateSubscriptionTokenCF(activeCompany.id, token, lang);
      toast.success(t("tokenActivated"));
      setToken("");
      router.push("/dashboard");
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
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("tokenTitle")}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("tokenSubtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/support">
            <AppleButton variant="secondary" size="sm">
              <HelpCircle className="h-4 w-4" />
              {t("helpAndSupport")}
            </AppleButton>
          </Link>
          <AppleButton
            variant="danger"
            size="sm"
            onClick={() => setLogoutOpen(true)}
          >
            <LogOut className="h-4 w-4" />
            {t("signOut")}
          </AppleButton>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Token Form */}
        <GlassCard padding="lg" className="lg:col-span-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C6A033]/15 text-[#C6A033]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {t("enterActivationCode")}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {t("creditsExtend")}
              </p>
            </div>
          </div>

          <form onSubmit={handleActivate} className="space-y-4">
            <AppleSelect
              label={t("company")}
              value={activeCompany?.id ?? ""}
              onChange={(e) => selectCompany(e.target.value)}
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code ?? t("noCode")})
                </option>
              ))}
            </AppleSelect>

            <AppleInput
              label={t("activationToken")}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={t("egToken")}
              className="font-mono tracking-wider uppercase"
              leftIcon={<ShieldCheck className="h-4 w-4" />}
            />

            <AppleButton
              type="submit"
              variant="gold"
              size="lg"
              loading={submitting}
              className="w-full"
            >
              <CheckCircle2 className="h-4 w-4" />
              {t("activateSubscription")}
            </AppleButton>
          </form>
        </GlassCard>

        {/* Active Combined Status Card */}
        <GlassCard padding="lg" className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Crown className="h-5 w-5 text-[#C6A033]" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {t("subscriptionStatus")}
              </h2>
            </div>
            <StatusBadge
              label={isExpired ? t("subscriptionExpired") : t("statusActive")}
              tone={isExpired ? "red" : "green"}
            />
          </div>

          <div className="rounded-2xl bg-[var(--bg-subtle)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text-secondary)]">{t("planTier")}</span>
              <span className="text-sm font-bold text-[var(--brand)] dark:text-white">
                {activePlanName}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Users className="h-3.5 w-3.5" /> Staff Limit
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {userLimit} employees
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <GitBranch className="h-3.5 w-3.5" /> Branch Limit
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {branchLimit} branches
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Calendar className="h-3.5 w-3.5" /> {t("validUntil")}
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {combinedSubscription
                  ? formatDateDisplay(getSubscriptionEndDate(combinedSubscription), lang)
                  : "--"}
              </span>
            </div>
            <div className="flex items-center justify-between border-t apple-hairline pt-2">
              <span className="text-xs text-[var(--text-secondary)]">{t("remaining")}</span>
              <span className="text-sm font-bold text-[#C6A033] tabular-nums">
                {t("daysCount", { count: isExpired ? 0 : daysRemaining })}
              </span>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Individual Subscription Records */}
      {subscriptions.length > 0 && (
        <GlassCard>
          <h3 className="text-base font-bold text-[var(--text-primary)] mb-3">
            {t("subscriptionHistory", { count: subscriptions.length })}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b apple-hairline text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-4 font-medium">{t("tier")}</th>
                  <th className="py-2.5 pr-4 font-medium">{t("duration")}</th>
                  <th className="py-2.5 pr-4 font-medium">{t("seatsBranches")}</th>
                  <th className="py-2.5 pr-4 font-medium">{t("endDate")}</th>
                  <th className="py-2.5 font-medium">{t("status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y apple-hairline">
                {subscriptions.map((s) => {
                  const expired = isSubscriptionExpired(s);
                  const rem = getDaysRemaining(s);
                  return (
                    <tr key={s.id}>
                      <td className="py-3 pr-4 font-semibold text-[var(--text-primary)]">
                        {resolvePlanName(s.userLimit)}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        {s.term} {s.section}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        {t("staffBranchesLine", { staff: s.userLimit ?? 0, branches: s.branchLimit ?? 1 })}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        {formatDateDisplay(getSubscriptionEndDate(s), lang)}
                      </td>
                      <td className="py-3">
                        <StatusBadge
                          label={expired ? t("statusExpired") : t("daysLeftShort", { count: rem })}
                          tone={expired ? "red" : "green"}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => void signOut()}
        title={t("signOutTitle")}
        message={t("signOutMsg")}
        confirmLabel={t("signOut")}
        destructive
      />
    </div>
  );
}
