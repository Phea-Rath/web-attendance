"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, Moon, Sun } from "lucide-react";
import {
  ChomnenhLoader,
  type ChomnenhLoaderSize,
} from "@/components/ui/ChomnenhLoader";
import { AppleButton } from "@/components/ui/AppleButton";

export default function LoadingPreviewPage() {
  const [size, setSize] = useState<ChomnenhLoaderSize>("lg");
  const [darkSurface, setDarkSurface] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Dashboard
            </Link>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Chomnenh &ldquo;ច&rdquo; Loading Animation Preview
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Review the animated brand emblem loader across sizes and surfaces.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() => setDarkSurface((prev) => !prev)}
            >
              {darkSurface ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  Light Surface
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  Dark Surface
                </>
              )}
            </AppleButton>
            <AppleButton size="sm" onClick={() => setFullscreenOpen(true)}>
              <Eye className="h-3.5 w-3.5" />
              Full-Page Preview
            </AppleButton>
          </div>
        </div>

        {/* Size Controls */}
        <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Active Preview Size
          </span>
          <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-1">
            {(["sm", "md", "lg"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSize(s)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold uppercase transition cursor-pointer ${
                  size === s
                    ? "bg-[#1A2B4C] text-white dark:bg-[#0a84ff]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Stage */}
        <div
          className={`relative overflow-hidden rounded-3xl border p-10 transition-colors ${
            darkSurface
              ? "dark border-white/10 bg-gradient-to-b from-[#132838] via-[#0C1924] to-[#070E15] text-white"
              : "border-[#1A2B4C]/10 bg-gradient-to-b from-white via-[#F3F6FA] to-[#E5ECF4] text-[#1A2B4C]"
          }`}
        >
          {/* Subtle corner watermark matching splash_screen.dart */}
          <svg
            width="240"
            height="260"
            viewBox="0 0 950 1024"
            fill="none"
            className={`pointer-events-none absolute -top-10 -right-10 ${
              darkSurface ? "text-white/[0.04]" : "text-[#1A2B4C]/[0.05]"
            }`}
            aria-hidden="true"
          >
            <path
              d="M 0 257 C 0 115 107 0 240 0 L 948 0 C 935 210 770 257 680 257 L 0 257 Z"
              fill="currentColor"
            />
            <path
              d="M 4 470 L 132 342 L 302 342 L 302 540 L 213 540 L 213 825 L 723 825 L 723 386 L 931 335 L 931 902 L 811 1021 L 123 1021 L 4 902 L 4 470 Z"
              fill="currentColor"
            />
          </svg>

          <div className="relative flex min-h-[220px] flex-col items-center justify-center gap-4">
            <ChomnenhLoader size={size} />
            <p className="text-xs font-semibold tracking-widest uppercase opacity-65">
              Loading · Chomnenh Attendance
            </p>
          </div>
        </div>

        {/* All Sizes Comparison Grid */}
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              { key: "sm", label: "Small (sm)", usage: "Modals & compact inline cards" },
              { key: "md", label: "Medium (md)", usage: "Default page & table loading" },
              { key: "lg", label: "Large (lg)", usage: "Full-screen / splash loading" },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="glass-panel flex flex-col items-center justify-center gap-3 rounded-2xl p-6 text-center"
            >
              <ChomnenhLoader size={item.key} />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {item.label}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {item.usage}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fullscreen Overlay Preview */}
      {fullscreenOpen && (
        <div
          onClick={() => setFullscreenOpen(false)}
          className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-5 backdrop-blur-md transition-colors ${
            darkSurface
              ? "dark bg-[#0C1924]/95 text-white"
              : "bg-[#F3F6FA]/95 text-[#1A2B4C]"
          }`}
        >
          <ChomnenhLoader size="lg" />
          <p className="text-xs font-semibold tracking-[0.2em] uppercase opacity-70">
            Click anywhere to close preview
          </p>
        </div>
      )}
    </div>
  );
}
