"use client";

import React from "react";
import { Shield } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { PrivacyPolicyContent } from "@/components/features/PrivacyPolicyContent";

export default function PrivacyPolicyPage() {
  const { t } = useI18n();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand)] text-white">
          <Shield className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("privacyPolicy")}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Chomnenh Technology · Last Updated September 02, 2026
          </p>
        </div>
      </div>

      <PrivacyPolicyContent />
    </div>
  );
}
