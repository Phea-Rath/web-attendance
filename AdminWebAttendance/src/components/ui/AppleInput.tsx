"use client";

import React from "react";
import { cn } from "@/lib/utils/time";

interface InputBaseProps {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export function AppleInput({
  label,
  hint,
  error,
  leftIcon,
  rightSlot,
  className,
  ...rest
}: InputBaseProps & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-xs font-medium tracking-wide text-[var(--text-secondary)]">
          {label}
        </label>
      )}
      <div
        data-snow-card
        className={cn(
          "flex items-center gap-2 rounded-xl border bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm transition-all",
          "focus-within:ring-2 focus-within:ring-[var(--brand)]/25 dark:focus-within:ring-[var(--brand-fill-dark)]/35",
          error
            ? "border-[#ff3b30] ring-2 ring-[#ff3b30]/20"
            : "apple-hairline",
        )}
      >
        {leftIcon && (
          <span className="shrink-0 text-[var(--text-secondary)]">{leftIcon}</span>
        )}
        <input
          className={cn(
            "w-full bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:outline-none",
            className,
          )}
          {...rest}
        />
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
      {error && <p className="text-xs text-[#ff3b30]">{error}</p>}
      {!error && hint && (
        <p className="text-xs text-[var(--text-secondary)]">{hint}</p>
      )}
    </div>
  );
}

export function AppleTextarea({
  label,
  hint,
  error,
  className,
  ...rest
}: InputBaseProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-xs font-medium tracking-wide text-[var(--text-secondary)]">
          {label}
        </label>
      )}
      <textarea
        className={cn(
          "w-full rounded-xl border bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/25 dark:focus-within:ring-[var(--brand-fill-dark)]/35",
          error ? "border-[#ff3b30]" : "apple-hairline",
          className,
        )}
        {...rest}
      />
      {error && <p className="text-xs text-[#ff3b30]">{error}</p>}
      {!error && hint && (
        <p className="text-xs text-[var(--text-secondary)]">{hint}</p>
      )}
    </div>
  );
}

export function AppleSelect({
  label,
  hint,
  error,
  className,
  children,
  ...rest
}: InputBaseProps & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-xs font-medium tracking-wide text-[var(--text-secondary)]">
          {label}
        </label>
      )}
      <select
        className={cn(
          "w-full rounded-xl border bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/25 dark:focus:ring-[var(--brand-fill-dark)]/35",
          error ? "border-[#ff3b30]" : "apple-hairline",
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      {error && <p className="text-xs text-[#ff3b30]">{error}</p>}
      {!error && hint && (
        <p className="text-xs text-[var(--text-secondary)]">{hint}</p>
      )}
    </div>
  );
}
