"use client";

import React, { useState } from "react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  requirePassword = false,
  passwordLabel = "Confirm with Password",
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (password?: string) => Promise<void> | void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requirePassword?: boolean;
  passwordLabel?: string;
  loading?: boolean;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (requirePassword && !password.trim()) {
      setError("Please enter your password to confirm.");
      return;
    }
    setError(null);
    await onConfirm(requirePassword ? password : undefined);
    setPassword("");
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        setPassword("");
        setError(null);
        onClose();
      }}
      title={title}
      maxWidth="max-w-md"
      footer={
        <>
          <AppleButton
            variant="secondary"
            onClick={() => {
              setPassword("");
              setError(null);
              onClose();
            }}
            disabled={loading}
          >
            {cancelLabel}
          </AppleButton>
          <AppleButton
            variant={destructive ? "danger" : "primary"}
            onClick={handleConfirm}
            loading={loading}
          >
            {confirmLabel}
          </AppleButton>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {message}
        </p>
        {requirePassword && (
          <AppleInput
            type="password"
            label={passwordLabel}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            error={error ?? undefined}
          />
        )}
      </div>
    </ModalSheet>
  );
}
