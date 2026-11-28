"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  Clock,
  FileText,
  GitBranch,
  Layers,
  Megaphone,
  Search,
  Send,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useI18n } from "@/providers/I18nProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { fetchEmployeesWithProfiles, type EmployeeWithProfile } from "@/lib/firebase/repositories/employee";

export function SpotlightSearch({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const { activeCompany } = useCompany();
  const [query, setQuery] = useState("");
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);

  useEffect(() => {
    if (!open || !activeCompany?.id) return;
    fetchEmployeesWithProfiles(activeCompany.id).then(setEmployees).catch(() => {});
  }, [open, activeCompany?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const navItems = useMemo(
    () => [
      { label: t("dashboard"), href: "/dashboard", icon: BarChart3, group: "Navigation" },
      { label: t("attendance"), href: "/attendances", icon: Clock, group: "Navigation" },
      { label: t("reasons"), href: "/missing-attendances", icon: ShieldAlert, group: "Navigation" },
      { label: t("reports"), href: "/reports", icon: FileText, group: "Navigation" },
      { label: t("absents"), href: "/absents", icon: UserCheck, group: "Navigation" },
      { label: t("employees"), href: "/employees", icon: Users, group: "Navigation" },
      { label: t("requests"), href: "/requests", icon: FileText, group: "Navigation" },
      { label: t("schedules"), href: "/schedules", icon: Calendar, group: "Navigation" },
      { label: t("shiftSwaps"), href: "/shift-swaps", icon: ArrowLeftRight, group: "Navigation" },
      { label: t("groups"), href: "/groups", icon: Layers, group: "Navigation" },
      { label: t("branches"), href: "/branches", icon: GitBranch, group: "Navigation" },
      { label: t("news"), href: "/news", icon: Megaphone, group: "Navigation" },
      { label: t("departments"), href: "/departments", icon: Building2, group: "Organization" },
      { label: t("positions"), href: "/positions", icon: Briefcase, group: "Organization" },
      { label: t("leaveTypes"), href: "/leave-types", icon: FileText, group: "Organization" },
      { label: t("holidays"), href: "/holidays", icon: Calendar, group: "Organization" },
      { label: t("companies"), href: "/companies", icon: Building2, group: "System" },
      { label: t("telegramService"), href: "/telegram-service", icon: Send, group: "System" },
      { label: t("loginDevices"), href: "/login-devices", icon: ShieldAlert, group: "System" },
      { label: t("settings"), href: "/settings", icon: Settings, group: "System" },
    ],
    [t],
  );

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems.slice(0, 8);
    return navItems.filter((n) => n.label.toLowerCase().includes(q) || n.href.toLowerCase().includes(q));
  }, [navItems, query]);

  const filteredEmployees = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return employees
      .filter((item) => {
        const name = item.profile?.name?.toLowerCase() ?? "";
        const staffId = item.employee.staffId?.toLowerCase() ?? "";
        const phone = item.profile?.phone?.toLowerCase() ?? "";
        return name.includes(q) || staffId.includes(q) || phone.includes(q);
      })
      .slice(0, 5);
  }, [employees, query]);

  if (!open) return null;

  const navigate = (href: string) => {
    setQuery("");
    onClose();
    router.push(href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-xl overflow-hidden rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b apple-hairline px-5 py-3.5">
          <Search className="h-5 w-5 text-[var(--text-secondary)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchSpotlight")}
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-3 space-y-4">
          {filteredNav.length > 0 && (
            <div>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {t("quickNavigation")}
              </p>
              <div className="space-y-0.5">
                {filteredNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => navigate(item.href)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-[var(--text-primary)]">
                        <Icon className="h-4 w-4 text-[var(--text-secondary)]" />
                        <span className="font-medium">{item.label}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredEmployees.length > 0 && (
            <div>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {t("employees")}
              </p>
              <div className="space-y-0.5">
                {filteredEmployees.map((emp) => (
                  <button
                    key={emp.employee.id}
                    type="button"
                    onClick={() => navigate(`/employees/${emp.employee.id}`)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">
                        {emp.profile?.name ?? "Employee"}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {emp.employee.staffId ?? emp.profile?.phone ?? emp.profile?.email ?? ""}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredNav.length === 0 && filteredEmployees.length === 0 && (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
              {t("noData")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
