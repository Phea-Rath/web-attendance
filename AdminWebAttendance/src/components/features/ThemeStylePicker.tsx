"use client";

import React from "react";
import { cn } from "@/lib/utils/time";
import { THEME_STYLES, type ThemeStyle } from "@/lib/theme";
import { useTheme } from "@/providers/ThemeProvider";
import { useI18n } from "@/providers/I18nProvider";

const LABELS: Record<ThemeStyle, { name: string; sub: string }> = {
  glass: { name: "themeGlass", sub: "themeGlassSub" },
  system: { name: "themeSystem", sub: "themeSystemSub" },
};

/** Miniature of each layout. Colours are fixed so each shows its own look. */
function Preview({ style }: { style: ThemeStyle }) {
  if (style === "system") {
    return (
      <svg viewBox="0 0 160 84" aria-hidden="true" className="block w-full">
        <rect width="160" height="84" fill="#f0f2f5" />
        <rect width="160" height="14" fill="#0b2545" />
        <rect x="8" y="4" width="6" height="6" fill="#fff" />
        <path d="M22 7h14M42 7h14M62 7h14" stroke="#fff" strokeWidth="2" opacity=".75" />
        <rect x="22" y="12" width="14" height="2" fill="#fff" />
        <g fill="#fff" stroke="#d5d9df">
          <rect x="8.5" y="22.5" width="69" height="53" rx="1" />
          <rect x="82.5" y="22.5" width="69" height="53" rx="1" />
        </g>
        <path d="M14 31h30M88 31h30" stroke="#000a1e" strokeWidth="2.5" />
        <path d="M14 42h56M14 50h56M14 58h56M88 42h56M88 50h40" stroke="#d5d9df" strokeWidth="2" />
        <rect x="88" y="60" width="24" height="9" rx="1" fill="#0073bf" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 160 84" aria-hidden="true" className="block w-full">
      <rect width="160" height="84" fill="#e9eef7" />
      <rect width="38" height="84" fill="#f9fafd" />
      <rect x="5" y="17" width="28" height="8" rx="3" fill="#1a2b4c" />
      <path d="M8 33h20M8 42h20M8 51h20M8 60h20" stroke="#c3cad6" strokeWidth="2.5" strokeLinecap="round" />
      <g fill="#fff">
        <rect x="46" y="16" width="50" height="58" rx="7" />
        <rect x="102" y="16" width="50" height="58" rx="7" />
      </g>
      <path d="M54 27h22M110 27h22" stroke="#1a2b4c" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="71" cy="50" r="11" fill="none" stroke="#34c759" strokeWidth="4" />
      <rect x="110" y="57" width="26" height="9" rx="4" fill="#1a2b4c" />
    </svg>
  );
}

export function ThemeStylePicker({
  labelledBy,
  className,
}: {
  labelledBy: string;
  className?: string;
}) {
  const { themeStyle, setThemeStyle } = useTheme();
  const { t } = useI18n();

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={cn("grid grid-cols-2 gap-3", className)}
    >
      {THEME_STYLES.map((style) => {
        const selected = themeStyle === style;
        return (
          <label
            key={style}
            className={cn(
              "block cursor-pointer overflow-hidden rounded-xl border transition-colors focus-within:ring-2 focus-within:ring-[var(--link)]",
              selected
                ? "border-[var(--link)] ring-1 ring-[var(--link)]"
                : "apple-hairline hover:bg-[var(--bg-subtle)]",
            )}
          >
            <Preview style={style} />
            <span className="flex items-start gap-2.5 border-t apple-hairline px-3 py-2.5">
              <input
                type="radio"
                name="theme-style"
                value={style}
                checked={selected}
                onChange={() => setThemeStyle(style)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand)] dark:accent-[var(--link)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[var(--text-primary)]">
                  {t(LABELS[style].name)}
                </span>
                <span className="block text-xs text-[var(--text-secondary)]">
                  {t(LABELS[style].sub)}
                </span>
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
