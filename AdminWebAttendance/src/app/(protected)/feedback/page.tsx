"use client";

import React, { useState } from "react";
import { CheckCircle2, Send, Star } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { submitUserFeedback } from "@/lib/firebase/repositories/plan";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";

const FEEDBACK_TOPIC_KEYS = [
  "featureRequest",
  "bugReport",
  "uiUx",
  "performance",
  "reportsAndExport",
  "other",
] as const;

export default function FeedbackPage() {
  const toast = useToast();
  const { user, profile } = useAuth();
  const { activeCompany } = useCompany();
  const { t } = useI18n();

  const [rating, setRating] = useState(5);
  const [topicKey, setTopicKey] = useState<string>(FEEDBACK_TOPIC_KEYS[0]);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState(profile?.phone ?? profile?.email ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [submittedOpen, setSubmittedOpen] = useState(false);

  const trimmedLen = message.trim().length;
  const topicLabel = t(topicKey);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (trimmedLen < 10) {
      toast.warning("Please provide at least 10 characters of feedback.");
      return;
    }
    if (trimmedLen > 500) {
      toast.warning("Feedback must be 500 characters or fewer.");
      return;
    }
    setSubmitting(true);
    try {
      await submitUserFeedback({
        userId: user.uid,
        companyId: activeCompany?.id,
        rating,
        message: `[${topicLabel}] ${message.trim()}`,
        contact,
      });
      setMessage("");
      setSubmittedOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {t("productFeedback")}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {t("feedbackSubtitle")}
        </p>
      </div>

      <GlassCard padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              {t("yourExperienceRating")} ({rating} / 5)
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="p-1 cursor-pointer transition-transform hover:scale-110"
                >
                  <Star
                    className={`h-7 w-7 ${
                      n <= rating
                        ? "fill-[#C6A033] text-[#C6A033]"
                        : "text-[var(--text-secondary)]/30"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <AppleSelect
            label={t("topic")}
            value={topicKey}
            onChange={(e) => setTopicKey(e.target.value)}
          >
            {FEEDBACK_TOPIC_KEYS.map((key) => (
              <option key={key} value={key}>
                {t(key)}
              </option>
            ))}
          </AppleSelect>

          <div className="space-y-1">
            <AppleTextarea
              label={`${t("feedback")} (10–500)`}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 500))}
              placeholder={t("feedbackPlaceholder")}
            />
            <p
              className={`text-right text-[11px] tabular-nums ${
                trimmedLen > 0 && trimmedLen < 10
                  ? "text-[#ff9f0a]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {trimmedLen} / 500
            </p>
          </div>

          <AppleInput
            label={t("phoneOrEmailOptional")}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder={t("phoneOrEmailOptional")}
          />

          <AppleButton type="submit" size="lg" className="w-full" loading={submitting}>
            <Send className="h-4 w-4" />
            {t("submitFeedback")}
          </AppleButton>
        </form>
      </GlassCard>

      <ModalSheet
        open={submittedOpen}
        onClose={() => setSubmittedOpen(false)}
        title={t("feedbackReceived")}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#34c759]/15 text-[#34c759]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("feedbackSubtitle")} (<strong>{topicLabel}</strong>)
          </p>
          <AppleButton className="w-full" onClick={() => setSubmittedOpen(false)}>
            {t("done")}
          </AppleButton>
        </div>
      </ModalSheet>
    </div>
  );
}
