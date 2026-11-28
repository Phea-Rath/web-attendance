"use client";

import React from "react";
import { cn } from "@/lib/utils/time";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: "none" | "sm" | "md" | "lg";
  interactive?: boolean;
}

export function GlassCard({
  children,
  className,
  padding = "md",
  interactive = false,
  ...rest
}: GlassCardProps) {
  const pad =
    padding === "none"
      ? ""
      : padding === "sm"
        ? "p-4"
        : padding === "lg"
          ? "p-6 sm:p-8"
          : "p-5";

  return (
    <div
      className={cn(
        "glass-panel rounded-2xl transition-all duration-200",
        interactive &&
          "hover:-translate-y-0.5 hover:shadow-xl cursor-pointer active:translate-y-0",
        pad,
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}
