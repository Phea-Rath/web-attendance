"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  GitBranch,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  Megaphone,
  Menu,
  Moon,
  QrCode,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/time";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useTheme } from "@/providers/ThemeProvider";
import { useI18n } from "@/providers/I18nProvider";
import { SpotlightSearch } from "@/components/ui/SpotlightSearch";
import { TopEmployeesModal } from "@/components/features/TopEmployeesModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { SystemMenuBar, isNavActive, type NavGroup } from "@/components/layout/SystemMenuBar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, user, settings } = useAuth();
  const {
    companies,
    activeCompany,
    activePlanName,
    daysRemaining,
    isExpired,
    loadingCompanies,
    loadingSubscription,
    pendingCounts,
  } = useCompany();
  const { darkMode, toggleDarkMode, themeStyle } = useTheme();
  const isSystem = themeStyle === "system";
  const { lang, toggleLang, t } = useI18n();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [topEmployeesOpen, setTopEmployeesOpen] = useState(false);

  const isSubscriptionAllowedRoute =
    pathname.startsWith("/promote") ||
    pathname.startsWith("/plan-subscription") ||
    pathname.startsWith("/token-active") ||
    pathname.startsWith("/support") ||
    pathname.startsWith("/privacy-policy") ||
    pathname.startsWith("/settings") ||
    (pathname.startsWith("/companies") && companies.length === 0);

  useEffect(() => {
    if (loadingCompanies || loadingSubscription) return;
    if (companies.length > 0 && isExpired && !isSubscriptionAllowedRoute) {
      router.replace("/promote");
    }
  }, [
    companies.length,
    isExpired,
    isSubscriptionAllowedRoute,
    loadingCompanies,
    loadingSubscription,
    router,
  ]);

  useEffect(() => {
    if (!activeCompany?.id || loadingCompanies || loadingSubscription || isExpired) return;
    if (settings?.topEmployeeEnabled === false) return;
    const now = new Date();
    if (now.getDate() !== 1) return;
    const key = `chomnenh_top_emp_shown_${now.getFullYear()}-${now.getMonth() + 1}_${activeCompany.id}`;
    if (typeof window !== "undefined" && !localStorage.getItem(key)) {
      localStorage.setItem(key, "1");
      queueMicrotask(() => setTopEmployeesOpen(true));
    }
  }, [
    activeCompany?.id,
    isExpired,
    loadingCompanies,
    loadingSubscription,
    settings?.topEmployeeEnabled,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setMobileMenuOpen(false);
    });
  }, [pathname]);

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        title: t("navCore"),
        items: [
          { label: t("dashboard"), href: "/dashboard", icon: LayoutDashboard },
          { label: t("attendance"), href: "/attendances", icon: Clock },
          {
            label: t("reasons"),
            href: "/missing-attendances",
            icon: AlertTriangle,
            badge: pendingCounts.attendanceReasons,
          },
          { label: t("reports"), href: "/reports", icon: BarChart3 },
          { label: t("absents"), href: "/absents", icon: UserCheck },
        ],
      },
      {
        title: t("operations"),
        items: [
          {
            label: t("employees"),
            href: "/employees",
            icon: Users,
            badge: pendingCounts.joins,
          },
          {
            label: t("requests"),
            href: "/requests",
            icon: FileText,
            badge: pendingCounts.requests,
          },
          { label: t("schedules"), href: "/schedules", icon: Calendar },
          {
            label: t("shiftSwaps"),
            href: "/shift-swaps",
            icon: ArrowLeftRight,
            badge: pendingCounts.shiftSwaps,
          },
          { label: t("groups"), href: "/groups", icon: Layers },
          { label: t("branches"), href: "/branches", icon: GitBranch },
          { label: t("news"), href: "/news", icon: Megaphone },
        ],
      },
      {
        title: t("organizationSection"),
        items: [
          { label: t("departments"), href: "/departments", icon: Building2 },
          { label: t("positions"), href: "/positions", icon: Briefcase },
          { label: t("leaveTypes"), href: "/leave-types", icon: FileText },
          { label: t("holidays"), href: "/holidays", icon: Calendar },
        ],
      },
      {
        title: t("systemSection"),
        items: [
          { label: t("company"), href: "/companies", icon: Building2 },
          { label: t("telegramService"), href: "/telegram-service", icon: Send },
          { label: t("loginDevices"), href: "/login-devices", icon: ShieldAlert },
          { label: t("planAndSubscription"), href: "/plan-subscription", icon: CreditCard },
          { label: t("token"), href: "/token-active", icon: KeyRound },
          { label: t("appShowcase"), href: "/promote", icon: Sparkles },
          { label: t("settings"), href: "/settings", icon: Settings },
          { label: t("helpAndSupport"), href: "/support", icon: HelpCircle },
        ],
      },
    ],
    [t, pendingCounts],
  );

  // The menu bar shows the dashboard as its own tab, ahead of the sections.
  const [coreGroup, ...otherGroups] = navGroups;
  const [homeItem, ...attendanceItems] = coreGroup.items;
  const menuGroups: NavGroup[] = [
    { title: t("attendance"), items: attendanceItems },
    ...otherGroups,
  ];

  const headerButton = isSystem
    ? "border-transparent text-white hover:bg-[var(--menu-bar-active)]"
    : "apple-hairline bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]";

  const companyLogo = (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-black/8 dark:ring-white/15",
        isSystem ? "h-8 w-8" : "h-11 w-11",
        activeCompany?.logo ? "bg-transparent" : "bg-[var(--brand)]",
      )}
    >
      {activeCompany?.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={activeCompany.logo}
          alt={activeCompany.name}
          className="h-full w-full object-cover"
        />
      ) : (
        <Image
          src="/assets/logo-hr.png"
          alt={activeCompany?.name ?? "Company"}
          width={44}
          height={44}
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );

  const mobileTabs = useMemo(
    () => [
      { label: t("attendance"), href: "/attendances", icon: Clock },
      { label: t("reports"), href: "/reports", icon: BarChart3 },
      { label: t("home"), href: "/dashboard", icon: LayoutDashboard },
      {
        label: t("reasons"),
        href: "/missing-attendances",
        icon: AlertTriangle,
        badge: pendingCounts.attendanceReasons,
      },
      { label: t("profile"), href: "/profile", icon: Users },
    ],
    [t, pendingCounts.attendanceReasons],
  );

  const displayName =
    profile?.name ?? user?.displayName ?? user?.email?.split("@")[0] ?? t("admin");

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Company Identity Row */}
      <div className="border-b apple-hairline p-3.5">
        <Link
          href="/companies"
          className="group relative flex items-center gap-3 rounded-2xl p-2 transition-colors duration-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
        >
          {companyLogo}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
                {activeCompany?.name || t("company")}
              </p>
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  isExpired ? "bg-[#ff3b30]" : "bg-[#34c759]",
                )}
              />
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="truncate font-medium text-[#a3801a] dark:text-[#f5d061]">
                {activePlanName}
              </span>
            </div>
            {activeCompany?.address && (
              <p className="truncate text-[10px] text-[var(--text-secondary)]">
                {activeCompany.address}
              </p>
            )}
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]" />
        </Link>
      </div>

      {/* Nav Items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-all",
                      active
                        ? "bg-[var(--brand)] text-white shadow-sm dark:bg-[var(--brand-fill-dark)]"
                        : "text-[var(--text-primary)]/85 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-white" : "text-[var(--text-secondary)]",
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={cn(
                          "ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          active
                            ? "bg-white/25 text-white"
                            : "bg-[#ff3b30] text-white",
                        )}
                      >
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Frosted Bottom Profile Card */}
      <div className="border-t apple-hairline p-3.5">
        <Link
          href="/profile"
          className="group flex items-center gap-3 rounded-2xl border border-white/65 bg-white/55 p-2.5 shadow-[0_4px_18px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/80 dark:border-white/10 dark:bg-white/[0.05] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] dark:hover:bg-white/[0.09]"
        >
          <div className="relative shrink-0">
            <ProfileAvatar
              src={profile?.profileUrl}
              name={displayName}
              size="sm"
              className="h-9 w-9 text-xs"
            />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#34c759] dark:border-[#0d1628]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
              {displayName}
            </p>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {profile?.email ?? profile?.phone ?? "Administrator"}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Subtle Apple Ambient Wallpaper Orbs for Frosted-Glass Refraction */}
      <div
        aria-hidden="true"
        className="ambient-orbs pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
      >
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[var(--link)]/12 blur-3xl dark:bg-[var(--brand-fill-dark)]/14" />
        <div className="absolute right-0 top-1/4 h-[28rem] w-[28rem] rounded-full bg-[#C6A033]/10 blur-3xl dark:bg-[#d4af37]/10" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-[var(--brand)]/8 blur-3xl dark:bg-[#5ac8fa]/8" />
      </div>

      <div className="relative z-10 flex min-h-screen">
      {/* Desktop Sidebar */}
      {!isSystem && (
        <aside className="glass-sidebar sticky top-0 hidden h-screen w-64 shrink-0 border-r lg:block">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="glass-sidebar h-full w-72 border-r"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end p-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl p-2 text-[var(--text-secondary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[calc(100%-3rem)]">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Frosted Header Bar */}
        <header
          className={cn(
            "sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 print:hidden",
            isSystem ? "h-14 bg-[var(--menu-bar)]" : "glass-sidebar h-16 border-b",
          )}
        >
          <div className="flex h-full items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={cn("rounded-xl border p-2 lg:hidden", isSystem ? headerButton : "border-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]")}
              aria-label={t("openMenu")}
            >
              <Menu className="h-5 w-5" />
            </button>

            {isSystem ? (
              <>
                <Link
                  href="/companies"
                  className="hidden items-center gap-2.5 text-white lg:flex"
                >
                  {companyLogo}
                  <span className="max-w-36 truncate text-sm font-bold">
                    {activeCompany?.name || t("company")}
                  </span>
                </Link>
                <SystemMenuBar home={homeItem} groups={menuGroups} pathname={pathname} />
              </>
            ) : (
                <button
                  type="button"
                  onClick={() => setSpotlightOpen(true)}
                  className="hidden sm:flex items-center gap-2.5 rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer w-64 justify-between"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Search className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t("search")}...</span>
                  </span>
                  <kbd className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold">
                    ⌘K
                  </kbd>
                </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSpotlightOpen(true)}
              title={`${t("search")} (⌘K)`}
              className={cn(
                "rounded-xl p-2",
                isSystem
                  ? "text-white hover:bg-[var(--menu-bar-active)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] sm:hidden",
              )}
              aria-label={t("search")}
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => router.push("/company-qr")}
              title={t("qrCode")}
              className={cn("flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer", headerButton)}
            >
              <QrCode className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTopEmployeesOpen(true)}
              title={t("topEmployees")}
              className={cn("flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer", headerButton)}
            >
              <Award className="h-4 w-4 text-[#C6A033]" />
            </button>

            <button
              type="button"
              onClick={() => router.push("/notifications")}
              title={t("notifications")}
              className={cn("relative flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer", headerButton)}
            >
              <Bell className="h-4 w-4" />
              {pendingCounts.notifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff3b30] px-1 text-[9px] font-bold text-white tabular-nums">
                  {pendingCounts.notifications > 9 ? "9+" : pendingCounts.notifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className={cn("flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer", headerButton)}
              title={t("language")}
            >
              <span>{lang === "km" ? "🇰🇭 KM" : "🇺🇸 EN"}</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? t("lightMode") : t("darkMode")}
              className={cn("flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer", headerButton)}
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-[#ff9f0a]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {isSystem && (
              <Link
                href="/profile"
                title={displayName}
                aria-label={t("profile")}
                className="ml-1 hidden lg:block"
              >
                <ProfileAvatar
                  src={profile?.profileUrl}
                  name={displayName}
                  size="sm"
                  className="h-8 w-8 text-xs"
                />
              </Link>
            )}
          </div>
        </header>

        {/* Subscription Alert Banner if Expired or Expiring Soon */}
        {isExpired && !pathname.startsWith("/promote") && !pathname.startsWith("/plan-subscription") && !pathname.startsWith("/token-active") && (
          <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ff3b30]/25 bg-[#ff3b30]/10 px-4 py-3 text-xs sm:mx-6 print:hidden">
            <div className="flex items-center gap-2.5 text-[#c62218] dark:text-[#ff6961]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="font-semibold">
                {t("subscriptionExpired")} — {t("renewSoon")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/token-active"
                className="rounded-xl bg-[#C6A033] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b59129]"
              >
                {t("activate")}
              </Link>
              <Link
                href="/plan-subscription"
                className="rounded-xl bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
              >
                {t("planAndSubscription")}
              </Link>
            </div>
          </div>
        )}

        {!isExpired && daysRemaining > 0 && daysRemaining <= 7 && (
          <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ff9f0a]/30 bg-[#ff9f0a]/10 px-4 py-2.5 text-xs sm:mx-6 print:hidden">
            <span className="font-medium text-[#b86700] dark:text-[#ffb340]">
              {activePlanName} · {daysRemaining} {t("daysRemaining")} — {t("renewSoon")}
            </span>
            <StatusBadge label={t("daysShort", { count: daysRemaining })} tone="orange" />
          </div>
        )}

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Dock (Matches Flutter 5-tab layout) */}
      <nav className="glass-sidebar fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t py-2 px-1 lg:hidden print:hidden">
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = isNavActive(pathname, tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-medium transition-colors",
                active
                  ? "text-[var(--brand)] dark:text-[var(--link-dark)] font-semibold"
                  : "text-[var(--text-secondary)]",
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="absolute right-1.5 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff3b30] px-1 text-[9px] font-bold text-white">
                  {tab.badge > 9 ? "9+" : tab.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <SpotlightSearch open={spotlightOpen} onClose={() => setSpotlightOpen(false)} />
      <TopEmployeesModal open={topEmployeesOpen} onClose={() => setTopEmployeesOpen(false)} />
      </div>
    </div>
  );
}
