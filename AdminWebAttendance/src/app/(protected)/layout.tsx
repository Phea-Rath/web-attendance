"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { AppShell } from "@/components/layout/AppShell";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, loading, emailVerificationPending } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (emailVerificationPending) {
      router.replace("/login?verify=1");
    }
  }, [user, loading, emailVerificationPending, router]);

  if (loading || !user || emailVerificationPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)]">
        <ChomnenhLoader />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
