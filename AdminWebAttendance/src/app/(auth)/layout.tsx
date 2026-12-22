"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, loading, emailVerificationPending } = useAuth();

  useEffect(() => {
    if (!loading && user && !emailVerificationPending) {
      router.replace("/");
    }
  }, [user, loading, emailVerificationPending, router]);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[var(--bg-canvas)]">
      {/* Ambient Apple Glass Blobs */}
      <div className="ambient-orbs pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-28 -top-28 h-96 w-96 rounded-full bg-[var(--brand)]/12 blur-3xl dark:bg-[var(--brand-fill-dark)]/15" />
        <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-[#C6A033]/12 blur-3xl dark:bg-[#d4af37]/10" />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
