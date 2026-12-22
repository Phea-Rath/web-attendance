"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils/time";

export type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  title?: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, title?: string) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = "info", title?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant, title }]);
      setTimeout(() => {
        removeToast(id);
      }, 4200);
    },
    [removeToast],
  );

  const value: ToastContextValue = {
    showToast,
    success: (m, t) => showToast(m, "success", t),
    error: (m, t) => showToast(m, "error", t),
    warning: (m, t) => showToast(m, "warning", t),
    info: (m, t) => showToast(m, "info", t),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-[100] flex w-full max-w-sm flex-col gap-2.5 sm:right-6 sm:top-6"
      >
        {toasts.map((item) => {
          const icon =
            item.variant === "success" ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#34c759]" />
            ) : item.variant === "error" ? (
              <AlertCircle className="h-5 w-5 shrink-0 text-[#ff3b30]" />
            ) : item.variant === "warning" ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#ff9f0a]" />
            ) : (
              <Info className="h-5 w-5 shrink-0 text-[var(--link)]" />
            );

          return (
            <div
              key={item.id}
              className={cn(
                "glass-panel pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 text-sm transition-all duration-200",
                "shadow-lg ring-1 ring-black/5 dark:ring-white/10",
              )}
            >
              <div className="mt-0.5">{icon}</div>
              <div className="min-w-0 flex-1">
                {item.title && (
                  <p className="font-semibold text-[var(--text-primary)]">{item.title}</p>
                )}
                <p className="text-[13px] leading-snug text-[var(--text-primary)]/90 break-words">
                  {item.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
