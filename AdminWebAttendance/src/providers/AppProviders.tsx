"use client";

import React from "react";
import { ToastProvider } from "@/providers/ToastProvider";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { I18nProvider } from "@/providers/I18nProvider";
import { AuthProvider } from "@/providers/AuthProvider";
import { CompanyProvider } from "@/providers/CompanyProvider";
import { SeasonalSnow } from "@/components/ui/SeasonalSnow";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <CompanyProvider>{children}</CompanyProvider>
          </AuthProvider>
        </I18nProvider>
        <SeasonalSnow />
      </ThemeProvider>
    </ToastProvider>
  );
}
