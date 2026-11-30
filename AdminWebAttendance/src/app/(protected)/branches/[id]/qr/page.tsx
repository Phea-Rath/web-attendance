"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, Printer, Share2 } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { fetchBranchesForCompany } from "@/lib/firebase/repositories/branch";
import {
  downloadQrPosterPng,
  type QrPosterMetaRow,
  shareQrPoster,
} from "@/lib/utils/qrPoster";
import type { Branch } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleQrPosterCard } from "@/components/features/AppleQrPosterCard";
import {
  ShareSheetModal,
  type SharePayloadData,
} from "@/components/ui/ShareSheetModal";

export default function BranchQrPage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { t } = useI18n();
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [shareData, setShareData] = useState<SharePayloadData | null>(null);

  useEffect(() => {
    if (!activeCompany?.id || !params.id) return;
    const companyId = activeCompany.id;
    const branchId = params.id;
    queueMicrotask(() => {
      setLoading(true);
      fetchBranchesForCompany(companyId)
        .then((list) => setBranch(list.find((b) => b.id === branchId) ?? null))
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [activeCompany?.id, params.id]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
      </div>
    );
  }

  if (!branch) {
    return (
      <GlassCard className="py-12 text-center text-sm text-[var(--text-secondary)]">
        {t("branchNotFound")}
      </GlassCard>
    );
  }

  const qrPayload = JSON.stringify({
    type: "branch",
    id: branch.companyId,
    company_id: branch.companyId,
    branch_id: branch.id,
    name: branch.name,
  });

  const effectiveRadius =
    branch.lat != null && branch.lng != null
      ? (branch.distance ?? activeCompany?.distance ?? 100)
      : (branch.distance ?? activeCompany?.distance ?? 100);

  const metaRows: QrPosterMetaRow[] = [
    {
      iconText: "B",
      label: t("company"),
      value: activeCompany?.name ?? "--",
    },
    {
      iconText: "m",
      label: t("geofence"),
      value: `${effectiveRadius} m`,
    },
  ];

  const buildPosterOpts = () => {
    const canvas = qrWrapperRef.current?.querySelector("canvas");
    if (!canvas) return null;
    return {
      variant: "khqr" as const,
      sourceCanvas: canvas,
      title: branch.name,
      subtitle: branch.address,
      badgeText: t("branchQrBadge"),
      logoUrl: activeCompany?.logo,
      metaRows,
      footerText: t("branchPosterFooter", { radius: effectiveRadius }),
      fileName: `Branch_Poster_${branch.name.replace(/[^a-zA-Z0-9_-]/g, "_")}.png`,
    };
  };

  const handleDownloadPng = async () => {
    const opts = buildPosterOpts();
    if (!opts) return;
    try {
      await downloadQrPosterPng(opts);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleShare = async () => {
    const opts = buildPosterOpts();
    if (!opts) return;
    try {
      const res = await shareQrPoster(opts);
      if (res.outcome === "fallback") {
        setShareData({
          title: `${branch.name} — ${t("branchQr")}`,
          text: `${activeCompany?.name ?? ""}\n${opts.footerText}`,
          file: res.file,
          blob: res.blob,
          fileName: opts.fileName,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/branches"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backTo", { page: t("branches") })}
        </Link>
        <div className="flex flex-wrap gap-2">
          <AppleButton variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            {t("print")}
          </AppleButton>
          <AppleButton variant="secondary" size="sm" onClick={handleShare}>
            <Share2 className="h-3.5 w-3.5" />
            {t("share")}
          </AppleButton>
          <AppleButton size="sm" onClick={handleDownloadPng}>
            <Download className="h-3.5 w-3.5" />
            {t("downloadPng")}
          </AppleButton>
        </div>
      </div>

      {!branch.isActive && (
        <div className="rounded-2xl border border-[#ff3b30]/30 bg-[#ff3b30]/10 px-4 py-3 text-xs font-medium text-[#c62218] dark:text-[#ff6961]">
          {t("inactiveBranchWarning")}
        </div>
      )}

      <AppleQrPosterCard
        qrRef={qrWrapperRef}
        qrValue={qrPayload}
        headerBadge={t("branchQr")}
        title={branch.name}
        subtitle={branch.address}
        logoUrl={activeCompany?.logo}
        metaRows={metaRows}
      />

      <ShareSheetModal
        open={Boolean(shareData)}
        onClose={() => setShareData(null)}
        data={shareData}
      />
    </div>
  );
}
