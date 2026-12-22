"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/time";

interface AppleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "gold" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export function AppleButton({
  children,
  className,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  type = "button",
  ...rest
}: AppleButtonProps) {
  const sizeClass =
    size === "sm"
      ? "h-8 px-3 text-xs rounded-xl gap-1.5"
      : size === "lg"
        ? "h-12 px-6 text-[15px] rounded-2xl gap-2"
        : "h-10 px-4 text-sm rounded-xl gap-2";

  const variantClass =
    variant === "primary"
      ? "bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)] dark:bg-[var(--brand-fill-dark)] dark:hover:bg-[var(--brand-fill-dark-hover)] shadow-sm"
      : variant === "gold"
        ? "bg-[#C6A033] text-white hover:bg-[#b59129] shadow-sm"
        : variant === "danger"
          ? "bg-[#ff3b30] text-white hover:bg-[#e53228] dark:bg-[#ff453a] shadow-sm"
          : variant === "ghost"
            ? "bg-transparent text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
            : "bg-[var(--bg-subtle)] text-[var(--text-primary)] border apple-hairline hover:bg-black/[0.07] dark:hover:bg-white/10";

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-all duration-150 select-none active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
        sizeClass,
        variantClass,
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}
