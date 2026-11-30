"use client";

import React from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Copy } from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import type { QrPosterMetaRow } from "@/lib/utils/qrPoster";

export interface AppleQrPosterCardProps {
  qrRef: React.RefObject<HTMLDivElement | null>;
  qrValue: string;
  headerBadge: string;
  title: string;
  subtitle?: string | null;
  logoUrl?: string | null;
  metaRows: QrPosterMetaRow[];
  copyableFirstRowValue?: string | null;
  onCopyFirstRow?: () => void;
}

/** Apple HIG frosted-glass portrait QR poster matching the 1080x1520 PNG exporter. */
export function AppleQrPosterCard({
  qrRef,
  qrValue,
  headerBadge,
  title,
  subtitle,
  logoUrl,
  metaRows,
  copyableFirstRowValue,
  onCopyFirstRow,
}: AppleQrPosterCardProps) {
  const { t } = useI18n();
  return (
    <div className="relative mx-auto w-full max-w-[400px] overflow-hidden rounded-[32px] border border-white/60 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] backdrop-blur-2xl shadow-[0_24px_60px_rgba(26,43,76,0.14)] print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:bg-transparent print:shadow-none print:backdrop-blur-none">
      {/* Ambient Apple HIG Glows */}
      <div className="pointer-events-none absolute -top-16 -left-16 h-48 w-48 rounded-full bg-[#007aff]/15 blur-3xl print:hidden" />
      <div className="pointer-events-none absolute -bottom-16 -right-16 h-52 w-52 rounded-full bg-[#C6A033]/18 blur-3xl print:hidden" />

      <div className="relative px-6 pt-6 pb-5">
        {/* Top Brand Wordmark */}
        <div className="mb-5 flex items-center justify-center gap-2">
          <span className="text-[18px] font-bold tracking-tight text-[#1A2B4C] dark:text-white">
            CHOMNENH
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#C6A033]" />
          <span className="text-[18px] font-bold tracking-tight text-[#007aff] dark:text-[#0a84ff]">
            QR
          </span>
        </div>

        {/* Centered White Ticket Card */}
        <div className="mx-auto w-full max-w-[276px] overflow-hidden rounded-[24px] border border-black/[0.06] dark:border-white/10 bg-white/95 dark:bg-white/[0.96] shadow-[0_12px_32px_rgba(26,43,76,0.10)]">
          {/* Royal Navy Header Band */}
          <div className="relative flex h-10 items-center justify-center bg-gradient-to-r from-[#1A2B4C] to-[#243B67]">
            <span className="text-[11px] font-bold tracking-[0.18em] text-white uppercase">
              {headerBadge}
            </span>
            <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#C6A033]" />
          </div>

          {/* Title & Subtitle */}
          <div className="px-5 pt-4 pb-3 text-left">
            <p className="text-[13px] font-bold leading-snug tracking-tight text-slate-900">
              {title}
            </p>
            {subtitle && (
              <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                {subtitle}
              </p>
            )}
          </div>

          {/* Dashed Hairline Divider */}
          <div className="mx-3 border-t border-dashed border-slate-200" />

          {/* Crisp QR Code with Centered Circular Emblem */}
          <div className="flex items-center justify-center p-5">
            <div ref={qrRef} className="relative inline-flex items-center justify-center">
              <QRCodeCanvas
                value={qrValue}
                size={200}
                level="H"
                includeMargin={false}
                fgColor="#1A2B4C"
                bgColor="#FFFFFF"
              />
              <div className="pointer-events-none absolute flex h-9 w-9 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-1 ring-black/5">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={title}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-full bg-[#1A2B4C] text-xs font-bold text-white ring-1 ring-inset ring-[#C6A033]">
                    C
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Apple HIG Inset Grouped Metadata List */}
        {metaRows.length > 0 && (
          <div className="mx-auto mt-5 w-full max-w-[276px] divide-y apple-hairline overflow-hidden rounded-2xl border apple-hairline bg-white/60 dark:bg-white/[0.06] backdrop-blur-md text-[12px] print:border-slate-200 print:bg-transparent print:backdrop-blur-none">
            {metaRows.slice(0, 2).map((row, idx) => (
              <div key={row.label} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <span className="flex shrink-0 items-center gap-2 font-medium text-[var(--text-secondary)]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1A2B4C]/10 dark:bg-white/15 text-[10px] font-bold text-[#1A2B4C] dark:text-white">
                    {row.iconText}
                  </span>
                  {row.label}
                </span>
                <span className="flex min-w-0 items-center gap-1.5 font-bold text-[var(--text-primary)]">
                  <span className="truncate tabular-nums">{row.value}</span>
                  {idx === 0 && copyableFirstRowValue && onCopyFirstRow && (
                    <button
                      type="button"
                      onClick={onCopyFirstRow}
                      className="rounded p-0.5 text-[#007aff] dark:text-[#0a84ff] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer print:hidden"
                      title={t("copy")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Subtle Frosted Footer */}
        <p className="mt-5 text-center text-[10px] font-semibold tracking-[0.16em] text-[var(--text-secondary)] uppercase">
          {t("chomnenhAttendancePlatform")}
        </p>
      </div>
    </div>
  );
}
