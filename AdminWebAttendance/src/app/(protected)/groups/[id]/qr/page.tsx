"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeCanvas } from "qrcode.react";
import { ArrowLeft, Download, Printer, Save, Share2 } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchGroupById,
  fetchGroupQrConfig,
  saveGroupQrConfig,
} from "@/lib/firebase/repositories/group";
import { downloadQrPosterPng, shareQrPoster } from "@/lib/utils/qrPoster";
import type { Group } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import {
  ShareSheetModal,
  type SharePayloadData,
} from "@/components/ui/ShareSheetModal";

export default function GroupQrPage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();
  const { user } = useAuth();
  const { activeCompany } = useCompany();
  const { t } = useI18n();
  const qrRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group | null>(null);
  const [qrConfigId, setQrConfigId] = useState<string | undefined>(undefined);
  const [isLateReason, setIsLateReason] = useState(false);
  const [isEarlyOutReason, setIsEarlyOutReason] = useState(false);
  const [isRate, setIsRate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shareData, setShareData] = useState<SharePayloadData | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!params.id) return;
    initializedRef.current = false;
    Promise.all([fetchGroupById(params.id), fetchGroupQrConfig(params.id)])
      .then(async ([g, cfg]) => {
        setGroup(g);
        if (cfg) {
          setQrConfigId(cfg.id);
          setIsLateReason(cfg.isLateReason);
          setIsEarlyOutReason(cfg.isEarlyOutReason);
          setIsRate(cfg.isRate);
          initializedRef.current = true;
        } else if (g && user?.uid) {
          // Auto-create initial group_qrs record matching mobile behavior
          const createdId = await saveGroupQrConfig({
            groupId: g.id,
            isLateReason: false,
            isEarlyOutReason: false,
            isRate: false,
            createdBy: user.uid,
          }).catch(() => undefined);
          if (createdId) setQrConfigId(createdId);
          initializedRef.current = true;
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [params.id, user?.uid]);

  // Debounced auto-save when toggling settings
  useEffect(() => {
    if (!initializedRef.current || !group || !user?.uid) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      saveGroupQrConfig({
        id: qrConfigId,
        groupId: group.id,
        isLateReason,
        isEarlyOutReason,
        isRate,
        createdBy: user.uid,
      })
        .then((id) => {
          if (!qrConfigId) setQrConfigId(id);
        })
        .catch(() => {});
    }, 450);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [isLateReason, isEarlyOutReason, isRate, group, qrConfigId, user?.uid]);

  const handleSaveSettings = async () => {
    if (!group || !user?.uid) return;
    setSaving(true);
    try {
      const id = await saveGroupQrConfig({
        id: qrConfigId,
        groupId: group.id,
        isLateReason,
        isEarlyOutReason,
        isRate,
        createdBy: user.uid,
      });
      setQrConfigId(id);
      toast.success(t("grpQrSaved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const buildPosterOpts = () => {
    const canvas = qrRef.current?.querySelector("canvas");
    if (!canvas || !group) return null;
    return {
      sourceCanvas: canvas,
      title: group.name ?? t("groupEvent"),
      subtitle: group.address || activeCompany?.name,
      badgeText: t("groupQrBadge", { type: group.type ?? "" }),
      footerText: t("grpPosterFooter"),
      fileName: `Group_Poster_${(group.name ?? "Event").replace(/[^a-zA-Z0-9_-]/g, "_")}.png`,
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
          title: `${group?.name ?? t("groupEventQr")}`,
          text: opts.footerText,
          file: res.file,
          blob: res.blob,
          fileName: opts.fileName,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading || !group) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
      </div>
    );
  }

  // Embed reason & rating flags directly in QR JSON payload for Flutter mobile parity
  const qrValue = JSON.stringify({
    type: "group",
    id: group.id,
    company_id: group.companyId,
    name: group.name,
    is_late_reason: isLateReason,
    is_early_out_reason: isEarlyOutReason,
    is_rate: isRate,
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={`/groups/${group.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToName", { name: group.name ?? "" })}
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

      <GlassCard padding="lg" className="text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C6A033]">
          {t("groupEventQr")}
        </p>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">{group.name}</h1>

        <div
          ref={qrRef}
          className="mx-auto inline-flex rounded-3xl bg-white p-6 shadow-md border apple-hairline"
        >
          <QRCodeCanvas
            value={qrValue}
            size={230}
            level="H"
            includeMargin
            fgColor="#1A2B4C"
          />
        </div>
      </GlassCard>

      <GlassCard className="space-y-4 print:hidden">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">
          {t("qrBehaviorSettings")}
        </h2>
        <div className="space-y-2.5 text-xs">
          <label className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] p-3 cursor-pointer">
            <span className="font-medium">{t("requireLateReason")}</span>
            <input
              type="checkbox"
              checked={isLateReason}
              onChange={(e) => setIsLateReason(e.target.checked)}
              className="h-4 w-4 accent-[#1A2B4C]"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] p-3 cursor-pointer">
            <span className="font-medium">{t("requireEarlyReason")}</span>
            <input
              type="checkbox"
              checked={isEarlyOutReason}
              onChange={(e) => setIsEarlyOutReason(e.target.checked)}
              className="h-4 w-4 accent-[#1A2B4C]"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] p-3 cursor-pointer">
            <span className="font-medium">{t("collectRating")}</span>
            <input
              type="checkbox"
              checked={isRate}
              onChange={(e) => setIsRate(e.target.checked)}
              className="h-4 w-4 accent-[#1A2B4C]"
            />
          </label>
        </div>

        <AppleButton onClick={handleSaveSettings} loading={saving}>
          <Save className="h-4 w-4" />
          {t("saveQrSettings")}
        </AppleButton>
      </GlassCard>

      <ShareSheetModal
        open={Boolean(shareData)}
        onClose={() => setShareData(null)}
        data={shareData}
      />
    </div>
  );
}
