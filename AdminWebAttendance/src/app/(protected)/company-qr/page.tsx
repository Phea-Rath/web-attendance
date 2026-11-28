"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Printer, Share2 } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  downloadQrPosterPng,
  type QrPosterMetaRow,
  shareQrPoster,
} from "@/lib/utils/qrPoster";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleQrPosterCard } from "@/components/features/AppleQrPosterCard";
import {
  ShareSheetModal,
  type SharePayloadData,
} from "@/components/ui/ShareSheetModal";

export default function CompanyQrPage() {
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { t } = useI18n();
  const qrRef = useRef<HTMLDivElement>(null);
  const [shareData, setShareData] = useState<SharePayloadData | null>(null);

  if (!activeCompany) {
    return (
      <GlassCard className="py-12 text-center text-sm text-[var(--text-secondary)]">
        {t("noActiveCompany")}
      </GlassCard>
    );
  }

  const qrPayload = JSON.stringify({
    type: "company",
    id: activeCompany.id,
    name: activeCompany.name,
    code: activeCompany.code ?? "",
  });

  const metaRows: QrPosterMetaRow[] = [
    {
      iconText: "#",
      label: t("companyCode"),
      value: activeCompany.code || "--",
    },
    {
      iconText: "m",
      label: t("geofence"),
      value: `${activeCompany.distance ?? 100} m`,
    },
  ];

  const buildPosterOpts = () => {
    const canvas = qrRef.current?.querySelector("canvas");
    if (!canvas) return null;
    return {
      variant: "khqr" as const,
      sourceCanvas: canvas,
      title: activeCompany.name,
      subtitle: activeCompany.address,
      badgeText: "COMPANY QR",
      codeText: activeCompany.code,
      logoUrl: activeCompany.logo,
      metaRows,
      footerText:
        "Scan this QR in Chomnenh Employee to join the company or clock in/out at reception.",
      fileName: `${activeCompany.name.replace(/[^a-zA-Z0-9_-]/g, "_")}_Poster_QR.png`,
    };
  };

  const handleDownload = async () => {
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
          title: `${activeCompany.name} — ${t("companyQr")}`,
          text: `${t("companyCode")}: ${activeCompany.code || "--"}\n${opts.footerText}`,
          file: res.file,
          blob: res.blob,
          fileName: opts.fileName,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCopyCode = async () => {
    if (!activeCompany.code) return;
    await navigator.clipboard.writeText(activeCompany.code);
    toast.success("Company join code copied!");
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backTo", { page: t("dashboard") })}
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
          <AppleButton size="sm" onClick={handleDownload}>
            <Download className="h-3.5 w-3.5" />
            {t("downloadPng")}
          </AppleButton>
        </div>
      </div>

      <AppleQrPosterCard
        qrRef={qrRef}
        qrValue={qrPayload}
        headerBadge={t("companyQr")}
        title={activeCompany.name}
        subtitle={activeCompany.address}
        logoUrl={activeCompany.logo}
        metaRows={metaRows}
        copyableFirstRowValue={activeCompany.code}
        onCopyFirstRow={handleCopyCode}
      />

      <ShareSheetModal
        open={Boolean(shareData)}
        onClose={() => setShareData(null)}
        data={shareData}
      />
    </div>
  );
}
