"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  Send,
  Share2,
} from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  canNativeShareFile,
  copyImageBlobToClipboard,
  copyTextToClipboard,
  triggerBlobDownload,
  tryNativeShare,
} from "@/lib/utils/webShare";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { AppleButton } from "@/components/ui/AppleButton";

export interface SharePayloadData {
  title: string;
  text: string;
  url?: string;
  file?: File;
  blob?: Blob;
  fileName?: string;
  secondaryAction?: {
    label: string;
    icon?: "pdf" | "excel";
    onClick: () => void | Promise<void>;
  };
}

/**
 * Apple HIG Frosted-Glass Share Sheet fallback & companion dialog so sharing
 * sends the actual file when native OS file sharing is supported, or downloads
 * the file immediately alongside messaging/clipboard shortcuts when unsupported.
 */
export function ShareSheetModal({
  open,
  onClose,
  data,
}: {
  open: boolean;
  onClose: () => void;
  data: SharePayloadData | null;
}) {
  const toast = useToast();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const isImageBlob = Boolean(
    data?.blob && data.blob.type.startsWith("image/"),
  );
  const supportsFileShare = canNativeShareFile(data?.file);

  const previewUrl = useMemo(() => {
    if (!open || !data?.blob || !data.blob.type.startsWith("image/")) {
      return null;
    }
    return URL.createObjectURL(data.blob);
  }, [open, data]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!data) return null;

  const encodedMessage = encodeURIComponent(`${data.title}\n${data.text}`);
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(
    data.url || (typeof window !== "undefined" ? window.location.href : ""),
  )}&text=${encodedMessage}`;
  const whatsappUrl = `https://wa.me/?text=${encodedMessage}`;
  const mailtoUrl = `mailto:?subject=${encodeURIComponent(data.title)}&body=${encodedMessage}`;

  const handleNativeFileShare = async () => {
    if (!data.file) return;
    setBusy(true);
    try {
      const outcome = await tryNativeShare({
        title: data.title,
        file: data.file,
      });
      if (outcome === "shared") {
        onClose();
        return;
      }
      if (outcome === "unsupported") {
        if (data.blob && data.fileName) {
          triggerBlobDownload(data.blob, data.fileName);
        }
        toast.info(
          "Your browser does not allow attaching files via Web Share — the file has been downloaded so you can send it directly.",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChannelShare = (channelName: string) => {
    if (data.blob && data.fileName) {
      triggerBlobDownload(data.blob, data.fileName);
      toast.info(
        `Downloaded ${data.fileName}. Attach it inside ${channelName}.`,
      );
    }
  };

  const handleCopyImage = async () => {
    if (!data.blob) return;
    const ok = await copyImageBlobToClipboard(data.blob);
    if (ok) {
      toast.success(t("imageCopied"));
    } else {
      toast.warning("Image clipboard copy is not supported in this browser.");
    }
  };

  const handleCopyText = async () => {
    const ok = await copyTextToClipboard(`${data.title}\n${data.text}`);
    if (ok) {
      toast.success(t("copiedToClipboard"));
    } else {
      toast.error("Unable to copy text.");
    }
  };

  const handleDownload = () => {
    if (data.blob && data.fileName) {
      triggerBlobDownload(data.blob, data.fileName);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={data.title}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--text-secondary)]">
          {t("shareSheetHint")}
        </p>

        {previewUrl && (
          <div className="flex justify-center rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={data.title}
              className="max-h-56 w-auto rounded-xl shadow-sm"
            />
          </div>
        )}

        <div className="rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-[var(--text-primary)] truncate">
              {data.fileName}
            </p>
            {data.blob && (
              <span className="shrink-0 text-[10px] font-mono">
                {Math.max(1, Math.round(data.blob.size / 1024))} KB
              </span>
            )}
          </div>
          <p className="mt-1 whitespace-pre-line">{data.text}</p>
        </div>

        {/* Action Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {supportsFileShare && (
            <AppleButton
              variant="primary"
              size="sm"
              loading={busy}
              onClick={handleNativeFileShare}
            >
              <Share2 className="h-3.5 w-3.5" />
              {t("systemShare")}
            </AppleButton>
          )}

          {data.blob && data.fileName && (
            <AppleButton
              variant={supportsFileShare ? "secondary" : "primary"}
              size="sm"
              onClick={handleDownload}
            >
              <Download className="h-3.5 w-3.5" />
              {isImageBlob ? t("downloadPng") : t("exportPdf")}
            </AppleButton>
          )}

          {data.secondaryAction && (
            <AppleButton
              variant="gold"
              size="sm"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await data.secondaryAction?.onClick();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {data.secondaryAction.icon === "excel" ? (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              {data.secondaryAction.label}
            </AppleButton>
          )}

          {isImageBlob && (
            <AppleButton variant="secondary" size="sm" onClick={handleCopyImage}>
              <ImageIcon className="h-3.5 w-3.5" />
              {t("copyImage")}
            </AppleButton>
          )}

          <AppleButton variant="secondary" size="sm" onClick={handleCopyText}>
            <Copy className="h-3.5 w-3.5" />
            {t("copySummary")}
          </AppleButton>
        </div>

        {/* Messaging / Email Channels (auto-downloads file so user can attach immediately) */}
        <div className="grid grid-cols-3 gap-2 border-t apple-hairline pt-3">
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleChannelShare("Telegram")}
            className="flex flex-col items-center gap-1.5 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Send className="h-4 w-4 text-[#007aff]" />
            <span>{t("shareViaTelegram")}</span>
          </a>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleChannelShare("WhatsApp")}
            className="flex flex-col items-center gap-1.5 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <MessageCircle className="h-4 w-4 text-[#34c759]" />
            <span>{t("shareViaWhatsApp")}</span>
          </a>
          <a
            href={mailtoUrl}
            onClick={() => handleChannelShare("Email")}
            className="flex flex-col items-center gap-1.5 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Mail className="h-4 w-4 text-[#ff9f0a]" />
            <span>{t("shareViaEmail")}</span>
          </a>
        </div>
      </div>
    </ModalSheet>
  );
}
