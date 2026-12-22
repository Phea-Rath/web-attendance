"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Crown,
  ExternalLink,
  GitBranch,
  KeyRound,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import {
  fetchAboutSystems,
  fetchPlansAndFeatures,
} from "@/lib/firebase/repositories/plan";
import {
  DEFAULT_ABOUT_SYSTEMS,
  type AboutSystems,
  type PlanFeature,
  type SubscriptionPlan,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

function parseFeatureLine(raw: string): { excluded: boolean; text: string } {
  const trimmed = raw.trim();
  if (trimmed.startsWith("!") || trimmed.startsWith("- ") || trimmed.startsWith("✕ ")) {
    return { excluded: true, text: trimmed.replace(/^[!\-✕]\s*/, "") };
  }
  if (/^\(excluded\)/i.test(trimmed)) {
    return { excluded: true, text: trimmed.replace(/^\(excluded\)\s*/i, "") };
  }
  return { excluded: false, text: trimmed };
}

export default function PlanSubscriptionPage() {
  const { lang, t } = useI18n();
  const {
    activePlanName,
    userLimit,
    branchLimit,
    staffCount,
    branches,
    daysRemaining,
    isExpired,
  } = useCompany();

  const [billingCycle, setBillingCycle] = useState<"month" | "year">("month");
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [features, setFeatures] = useState<Record<string, PlanFeature>>({});
  const [about, setAbout] = useState<AboutSystems>(DEFAULT_ABOUT_SYSTEMS);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);

  useEffect(() => {
    Promise.all([fetchPlansAndFeatures(), fetchAboutSystems()])
      .then(([res, aboutRes]) => {
        setPlans(res.plans);
        setFeatures(res.features);
        setAbout(aboutRes);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const activeBranches = branches.filter((b) => b.isActive).length + 1;
  const staffPct = userLimit > 0 ? Math.min(100, Math.round((staffCount / userLimit) * 100)) : 0;
  const branchPct =
    branchLimit > 0 ? Math.min(100, Math.round((activeBranches / branchLimit) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("planAndSubscription")}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("planSubtitle")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <SegmentedControl
            value={billingCycle}
            onChange={(v) => setBillingCycle(v as "month" | "year")}
            options={[
              { value: "month", label: t("monthly") },
              { value: "year", label: t("yearlySave") },
            ]}
          />
          <Link href="/token-active">
            <AppleButton variant="gold">
              <KeyRound className="h-4 w-4" />
              {t("activateToken")}
            </AppleButton>
          </Link>
        </div>
      </div>

      {/* Current Subscription Summary Banner + Usage Meters */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C6A033]/15 text-[#C6A033]">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {t("currentPlanValue", { name: activePlanName })}
                </h2>
                <StatusBadge
                  label={isExpired ? t("subscriptionExpired") : t("statusActive")}
                  tone={isExpired ? "red" : "green"}
                />
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                {t("seatsBranchesLine", { seats: userLimit, branches: branchLimit })}{" "}
                {isExpired ? t("zeroDaysLeft") : `${daysRemaining} ${t("daysRemaining")}`}
              </p>
            </div>
          </div>
          <a href={about.telegram} target="_blank" rel="noopener noreferrer">
            <AppleButton variant="secondary">
              <Send className="h-4 w-4 text-[var(--link)]" />
              {t("contactSalesTelegram")}
              <ExternalLink className="h-3.5 w-3.5" />
            </AppleButton>
          </a>
        </div>

        <div className="grid gap-4 border-t apple-hairline pt-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">{t("staffSeatsUsage")}</span>
              <span className="font-semibold tabular-nums">
                {staffCount} / {userLimit} ({staffPct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className={`h-full rounded-full transition-all ${
                  staffPct >= 90 ? "bg-[#ff3b30]" : "bg-[var(--link)]"
                }`}
                style={{ width: `${staffPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">{t("activeBranchesUsage")}</span>
              <span className="font-semibold tabular-nums">
                {activeBranches} / {branchLimit} ({branchPct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className={`h-full rounded-full transition-all ${
                  branchPct >= 90 ? "bg-[#ff3b30]" : "bg-[#34c759]"
                }`}
                style={{ width: `${branchPct}%` }}
              />
            </div>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : plans.length === 0 ? (
        <GlassCard className="py-12 text-center text-sm text-[var(--text-secondary)]">
          {t("noPlans")}
        </GlassCard>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const price = billingCycle === "month" ? plan.priceMonth : plan.priceYear;
            const saveText = billingCycle === "month" ? plan.saveMonth : plan.saveYear;
            const discountPct =
              billingCycle === "year" &&
              plan.priceMonth > 0 &&
              plan.priceYear > 0 &&
              plan.priceYear < plan.priceMonth * 12
                ? Math.round(
                    ((plan.priceMonth * 12 - plan.priceYear) / (plan.priceMonth * 12)) *
                      100,
                  )
                : 0;
            const featDoc = features[plan.planFeatureId];
            const featList =
              lang === "km" && featDoc?.km?.length
                ? featDoc.km
                : featDoc?.en ?? [];
            const isCurrent =
              !isExpired &&
              plan.name.toLowerCase() === activePlanName.toLowerCase();

            return (
              <GlassCard
                key={plan.id}
                className={`relative flex flex-col justify-between transition-all ${
                  plan.isPopular ? "ring-2 ring-[#C6A033] shadow-xl" : ""
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-[var(--text-primary)]">
                        {plan.name}
                      </h3>
                      {plan.subtitle && (
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {plan.subtitle}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {plan.isPopular && <StatusBadge label={t("popular")} tone="gold" />}
                      {discountPct > 0 && (
                        <StatusBadge label={`-${discountPct}%`} tone="green" />
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                        ${price.toFixed(price % 1 === 0 ? 0 : 2)}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        /{billingCycle === "month" ? t("perMonthShort") : t("perYearShort")}
                      </span>
                    </div>
                    {saveText && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#34c759]/12 px-2 py-0.5 text-[11px] font-semibold text-[#1c8c38] dark:text-[#6ee787]">
                        <Sparkles className="h-3 w-3" />
                        {t("saveValue", { value: saveText })}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--bg-subtle)] p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <Users className="h-3.5 w-3.5 text-[var(--link)]" />
                      <span>{t("staffCount", { count: plan.userLimit ?? 0 })}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <GitBranch className="h-3.5 w-3.5 text-[#C6A033]" />
                      <span>{t("branchesCount", { count: plan.branchLimit ?? 1 })}</span>
                    </div>
                  </div>

                  {plan.setupFee && plan.setupFee !== "0" && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t("setupFee")} <strong className="text-[var(--text-primary)]">${plan.setupFee}</strong>
                    </p>
                  )}

                  <ul className="space-y-2 border-t apple-hairline pt-3">
                    {featList.map((f, i) => {
                      const parsed = parseFeatureLine(f);
                      return (
                        <li
                          key={i}
                          className={`flex items-start gap-2 text-xs ${
                            parsed.excluded
                              ? "text-[var(--text-secondary)]/70 line-through"
                              : "text-[var(--text-primary)]/90"
                          }`}
                        >
                          {parsed.excluded ? (
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ff3b30]/60" />
                          ) : (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34c759]" />
                          )}
                          <span>{parsed.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="mt-6 pt-3">
                  {isCurrent ? (
                    <AppleButton variant="secondary" className="w-full" disabled>
                      {t("activePlan")}
                    </AppleButton>
                  ) : (
                    <AppleButton
                      variant={plan.isPopular ? "gold" : "primary"}
                      className="w-full"
                      onClick={() => setSelectedPlan(plan)}
                    >
                      {t("choosePlan", { plan: plan.name ?? "" })}
                    </AppleButton>
                  )}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        title={t("upgradeTo", { name: selectedPlan?.name ?? "" })}
        maxWidth="max-w-md"
      >
        {selectedPlan && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)]">
              {t("selectSalesChannel")}{" "}
              <strong className="text-[var(--text-primary)]">
                {selectedPlan.name} ({billingCycle === "month" ? t("monthly") : t("yearly")})
              </strong>
              .
            </p>
            <div className="space-y-2.5">
              <a
                href={`${about.telegram}?text=${encodeURIComponent(
                  `Hello Chomnenh, I want to subscribe to ${selectedPlan.name} (${billingCycle}).`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <span className="flex items-center gap-3 text-sm font-semibold text-[var(--text-primary)]">
                  <Send className="h-4 w-4 text-[var(--link)]" />
                  {t("telegramSales")}
                </span>
                <ExternalLink className="h-4 w-4 text-[var(--text-secondary)]" />
              </a>

              <a
                href={about.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <span className="flex items-center gap-3 text-sm font-semibold text-[var(--text-primary)]">
                  <MessageCircle className="h-4 w-4 text-[var(--link)]" />
                  Facebook Messenger
                </span>
                <ExternalLink className="h-4 w-4 text-[var(--text-secondary)]" />
              </a>

              <a
                href={`tel:${about.primaryPhone}`}
                className="flex items-center justify-between rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <span className="flex items-center gap-3 text-sm font-semibold text-[var(--text-primary)]">
                  <Phone className="h-4 w-4 text-[#34c759]" />
                  {t("callNumber", { phone: about.primaryPhone ?? "" })}
                </span>
                <ExternalLink className="h-4 w-4 text-[var(--text-secondary)]" />
              </a>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
