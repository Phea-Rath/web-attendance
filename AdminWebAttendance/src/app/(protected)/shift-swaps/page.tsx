"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeftRight, Check, Clock, Handshake, X } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  decideShiftSwapCF,
  subscribeCompanyShiftSwaps,
} from "@/lib/firebase/repositories/shiftSwap";
import { ApiRejectedError } from "@/lib/api/client";
import type { ShiftSwap, ShiftSwapParty } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleTextarea } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";

const DAY_KM: Record<string, string> = {
  Monday: "ចន្ទ",
  Tuesday: "អង្គារ",
  Wednesday: "ពុធ",
  Thursday: "ព្រហស្បតិ៍",
  Friday: "សុក្រ",
  Saturday: "សៅរ៍",
  Sunday: "អាទិត្យ",
};

function formatShiftParty(party?: ShiftSwapParty | null, lang: "en" | "km" = "en"): string {
  if (!party) return "--";
  const day = lang === "km" ? DAY_KM[party.dayName] ?? party.dayName : party.dayName;
  return `${day} ${party.start}–${party.end}`.trim();
}

export default function ShiftSwapsPage() {
  const toast = useToast();
  const { activeCompany, branches } = useCompany();
  const { lang, t } = useI18n();

  const [tab, setTab] = useState<"waiting" | "approved">("waiting");
  const [branchFilter, setBranchFilter] = useState("");
  const [waitingItems, setWaitingItems] = useState<ShiftSwap[]>([]);
  const [approvedItems, setApprovedItems] = useState<ShiftSwap[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modalTarget, setModalTarget] = useState<{
    swap: ShiftSwap;
    decision: "reject" | "cancel";
  } | null>(null);
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<Record<string, string | null>>({});

  // Staff photos, fetched once per user.
  useEffect(() => {
    const ids = [...waitingItems, ...approvedItems]
      .flatMap((s) => [s.requesterUserId, s.targetUserId])
      .filter((id): id is string => Boolean(id) && !(id! in photos));
    if (ids.length === 0) return;
    let cancelled = false;
    void fetchProfilesByUserIds(ids).then((map) => {
      if (cancelled) return;
      setPhotos((prev) => {
        const next = { ...prev };
        ids.forEach((id) => {
          next[id] = map[id]?.profileUrl ?? null;
        });
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [waitingItems, approvedItems, photos]);

  useEffect(() => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    queueMicrotask(() => setLoading(true));

    const unsubWaiting = subscribeCompanyShiftSwaps(
      companyId,
      ["pending_owner", "pending_target"],
      (items) => {
        setWaitingItems(items);
        setLoading(false);
      },
      () => setLoading(false),
    );
    const unsubApproved = subscribeCompanyShiftSwaps(
      companyId,
      ["approved"],
      (items) => {
        setApprovedItems(items);
        setLoading(false);
      },
      () => setLoading(false),
    );

    return () => {
      unsubWaiting();
      unsubApproved();
    };
  }, [activeCompany?.id]);

  const executeDecision = async (
    swap: ShiftSwap,
    decision: "approve" | "reject" | "cancel",
    noteText = "",
  ) => {
    if (!activeCompany?.id) return;
    setBusyId(swap.id);
    try {
      await decideShiftSwapCF({
        companyId: activeCompany.id,
        swapId: swap.id,
        decision,
        note: noteText,
        lang,
      });
      toast.success(
        decision === "approve"
          ? t("swapApproved")
          : decision === "reject"
            ? t("swapRejected")
            : t("swapCancelled"),
      );
      setModalTarget(null);
    } catch (err) {
      toast.error(
        err instanceof ApiRejectedError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err),
      );
    } finally {
      setBusyId(null);
    }
  };

  const branchMap = Object.fromEntries(branches.map((b) => [b.id, b.name]));
  const rawVisible = tab === "waiting" ? waitingItems : approvedItems;
  const visible = branchFilter
    ? rawVisible.filter((s) =>
        branchFilter === "__hq__" ? !s.branchId : s.branchId === branchFilter,
      )
    : rawVisible;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("shiftSwaps")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("swapSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {branches.length > 0 && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="h-9 rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="">{t("allBranches")}</option>
              <option value="__hq__">{t("companyHqDefault")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: "waiting", label: t("waiting"), count: waitingItems.length },
              { value: "approved", label: t("approved"), count: approvedItems.length },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-6 w-6" />}
          title={t("swapNone")}
          subtitle={
            tab === "waiting"
              ? t("swapNoneWaiting")
              : t("swapNoneApproved")
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((swap) => {
            const isSwap = swap.type === "swap";
            const isChange = swap.type === "change";
            const Icon = isChange ? Clock : isSwap ? ArrowLeftRight : Handshake;
            const busy = busyId === swap.id;
            return (
              <GlassCard key={swap.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative flex shrink-0 items-center">
                        <ProfileAvatar
                          src={swap.requesterUserId ? photos[swap.requesterUserId] : null}
                          name={swap.requesterName}
                          size="lg"
                        />
                        {!isChange && swap.targetName && (
                          <ProfileAvatar
                            src={swap.targetUserId ? photos[swap.targetUserId] : null}
                            name={swap.targetName}
                            size="md"
                            className="-ml-3 ring-2 ring-[var(--bg-canvas)]"
                          />
                        )}
                        <span className="absolute -bottom-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#C6A033] text-white ring-2 ring-[var(--bg-canvas)]">
                          <Icon className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {isChange
                            ? t("swapTitleChange", { a: swap.requesterName })
                            : isSwap
                            ? t("swapTitleSwap", { a: swap.requesterName, b: swap.targetName })
                            : t("swapTitleCover", { a: swap.requesterName, b: swap.targetName })}
                        </h2>
                        {swap.branchId && branchMap[swap.branchId] && (
                          <span className="mt-0.5 inline-block text-[11px] font-medium text-[#C6A033]">
                            {branchMap[swap.branchId]}
                          </span>
                        )}
                      </div>
                    </div>
                    <StatusBadge
                      label={
                        swap.status === "pending_owner"
                          ? t("needsApproval")
                          : swap.status === "pending_target"
                            ? t("waitingFor", { name: swap.targetName })
                            : t("approved")
                      }
                      tone={
                        swap.status === "pending_owner"
                          ? "orange"
                          : swap.status === "pending_target"
                            ? "blue"
                            : "green"
                      }
                    />
                  </div>

                  <div className="space-y-1.5 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3 text-xs">
                    <p>
                      <span className="text-[var(--text-secondary)]">{t("shiftLabel")} </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {formatShiftParty(swap.requesterShift, lang)}
                      </span>
                    </p>
                    {isChange && (
                      <p>
                        <span className="text-[var(--text-secondary)]">{t("newTimeLabel")} </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {formatShiftParty(swap.newShift, lang)}
                        </span>
                      </p>
                    )}
                    {isSwap && (
                      <p>
                        <span className="text-[var(--text-secondary)]">{t("forLabel")} </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {formatShiftParty(swap.targetShift, lang)}
                        </span>
                      </p>
                    )}
                    <p>
                      <span className="text-[var(--text-secondary)]">{t("datesLabel2")} </span>
                      <span className="font-medium tabular-nums text-[var(--text-primary)]">
                        {swap.dates.join(", ") || "--"}
                      </span>
                    </p>
                    {swap.reason && (
                      <p className="pt-1 text-[var(--text-secondary)]">
                        <span className="font-semibold text-[var(--text-primary)]">{t("reasonLabel")} </span>
                        {swap.reason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t apple-hairline pt-3">
                  {swap.status !== "approved" ? (
                    <>
                      <AppleButton
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          setNote("");
                          setModalTarget({ swap, decision: "reject" });
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                        {t("reject")}
                      </AppleButton>
                      {swap.status === "pending_owner" && (
                        <AppleButton
                          size="sm"
                          variant="primary"
                          loading={busy}
                          onClick={() => void executeDecision(swap, "approve")}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {t("approve")}
                        </AppleButton>
                      )}
                    </>
                  ) : (
                    <AppleButton
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        setNote("");
                        setModalTarget({ swap, decision: "cancel" });
                      }}
                    >
                      {t("cancelSwap")}
                    </AppleButton>
                  )}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={Boolean(modalTarget)}
        onClose={() => setModalTarget(null)}
        title={
          modalTarget?.decision === "reject"
            ? t("rejectRequestQ")
            : t("cancelSwapQ")
        }
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setModalTarget(null)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton
              variant="danger"
              loading={Boolean(modalTarget && busyId === modalTarget.swap.id)}
              onClick={() =>
                modalTarget &&
                void executeDecision(modalTarget.swap, modalTarget.decision, note.trim())
              }
            >
              {t("confirm")}
            </AppleButton>
          </>
        }
      >
        <AppleTextarea
          label={t("noteOptional")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("optionalExplanation")}
          rows={3}
        />
      </ModalSheet>
    </div>
  );
}
