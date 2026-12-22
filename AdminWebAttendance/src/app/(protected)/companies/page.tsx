"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Crosshair,
  Crown,
  Edit3,
  ExternalLink,
  GitBranch,
  Hash,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Plus,
  QrCode,
  Radar,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  createCompany,
  deleteCompany,
  updateCompany,
} from "@/lib/firebase/repositories/company";
import { uploadStorageFile } from "@/lib/firebase/repositories/helpers";
import { fetchTelegramSetting } from "@/lib/firebase/repositories/telegram";
import { compressImageFile } from "@/lib/utils/image";
import { cn, formatDateDisplay, formatDateTimeDisplay } from "@/lib/utils/time";
import type { Company, TelegramService } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

interface GroupedRowItem {
  key: string;
  label: string;
  value: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  externalHref?: string;
  onClick?: () => void;
}

function InsetGroupedSection({
  title,
  footer,
  rows,
}: {
  title: string;
  footer?: string;
  rows: GroupedRowItem[];
}) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        {title}
      </h2>
      <GlassCard padding="none" className="divide-y apple-hairline overflow-hidden">
        {rows.map((row) => {
          const Icon = row.icon;
          const isInteractive = Boolean(row.href || row.externalHref || row.onClick);
          const content = (
            <div
              className={cn(
                "flex min-h-[48px] items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors",
                isInteractive && "hover:bg-white/45 dark:hover:bg-white/[0.04]",
              )}
            >
              <span className="flex shrink-0 items-center gap-3 text-[var(--text-primary)]">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="font-medium">{row.label}</span>
              </span>

              <span className="flex min-w-0 items-center justify-end gap-1.5 text-right">
                <span className="min-w-0 break-words text-[var(--text-secondary)]">
                  {row.value}
                </span>
                {(row.href || row.onClick) && !row.externalHref && (
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]/55" />
                )}
                {row.externalHref && (
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--link)] dark:text-[var(--link-dark)]" />
                )}
              </span>
            </div>
          );

          if (row.href) {
            return (
              <Link key={row.key} href={row.href} className="block">
                {content}
              </Link>
            );
          }

          if (row.externalHref) {
            return (
              <a
                key={row.key}
                href={row.externalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
              >
                {content}
              </a>
            );
          }

          if (row.onClick) {
            return (
              <button
                key={row.key}
                type="button"
                onClick={row.onClick}
                className="block w-full text-left cursor-pointer"
              >
                {content}
              </button>
            );
          }

          return <div key={row.key}>{content}</div>;
        })}
      </GlassCard>
      {footer && (
        <p className="mt-2 px-1 text-xs text-[var(--text-secondary)]">{footer}</p>
      )}
    </section>
  );
}

function QuotaRow({
  href,
  icon: Icon,
  label,
  current,
  limit,
  suffix,
  barColor,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  current: number;
  limit: number;
  suffix?: string;
  barColor: string;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((current / limit) * 100)) : 0;
  return (
    <Link
      href={href}
      className="block px-5 py-3.5 transition-colors hover:bg-white/45 dark:hover:bg-white/[0.04]"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3 text-sm font-medium text-[var(--text-primary)]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
            <Icon className="h-4 w-4" />
          </span>
          <span>{label}</span>
        </span>
        <span className="flex items-center gap-1.5 text-sm tabular-nums text-[var(--text-secondary)]">
          <span>
            {current} / {limit}
            {suffix ? ` ${suffix}` : ""}
          </span>
          <ChevronRight className="h-4 w-4 text-[var(--text-secondary)]/55" />
        </span>
      </div>
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
        <div
          className={cn("h-full rounded-full transition-all duration-500", barColor)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </Link>
  );
}

export default function CompaniesPage() {
  const toast = useToast();
  const { user } = useAuth();
  const {
    companies,
    activeCompany,
    selectCompany,
    branches,
    staffCount,
    activePlanName,
    userLimit,
    branchLimit,
    daysRemaining,
    isExpired,
    loadingCompanies,
  } = useCompany();
  const { lang, t } = useI18n();

  const [telegramInfo, setTelegramInfo] = useState<TelegramService | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [distance, setDistance] = useState("100");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);

  const [deleting, setDeleting] = useState<Company | null>(null);

  useEffect(() => {
    const companyId = activeCompany?.id;
    if (!companyId) {
      queueMicrotask(() => setTelegramInfo(null));
      return;
    }
    let cancelled = false;
    fetchTelegramSetting(companyId)
      .then((res) => {
        if (!cancelled) setTelegramInfo(res);
      })
      .catch(() => {
        if (!cancelled) setTelegramInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCompany?.id]);

  useEffect(() => {
    if (!logoPreview) return;
    return () => URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  const selectLogoFile = (file: File | null) => {
    setLogoFile(file);
    setLogoPreview(file ? URL.createObjectURL(file) : null);
  };

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCode("");
    setEmail(user?.email ?? "");
    setPhone("");
    setAddress("");
    setDistance("100");
    setLat("11.5564");
    setLng("104.9282");
    setLogoUrl(null);
    selectLogoFile(null);
    setModalOpen(true);
  };

  const openEdit = (c: Company) => {
    setEditing(c);
    setName(c.name);
    setCode(c.code ?? "");
    setEmail(c.email ?? "");
    setPhone(c.phone ?? "");
    setAddress(c.address ?? "");
    setDistance(c.distance != null ? String(c.distance) : "100");
    setLat(c.lat != null ? String(c.lat) : "");
    setLng(c.lng != null ? String(c.lng) : "");
    setLogoUrl(c.logo ?? null);
    selectLogoFile(null);
    setModalOpen(true);
  };

  const captureGps = () => {
    if (!navigator.geolocation) {
      toast.warning(t("geoNotSupported"));
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        toast.success(t("gpsUpdated"));
        setCapturingGps(false);
      },
      (err) => {
        toast.error(err.message);
        setCapturingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("copiedValue", { label }));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const handleSave = async () => {
    if (!user?.uid || !name.trim()) {
      toast.warning(t("companyNameRequired"));
      return;
    }
    setSaving(true);
    try {
      let finalLogo = logoUrl;
      // Storage rules allow only companies/{companyId}.jpg, written by the
      // company's owner (as the apps use). A new company gets its logo once
      // it exists.
      const compressedLogo = logoFile ? await compressImageFile(logoFile, 512) : null;
      if (compressedLogo && editing) {
        finalLogo = await uploadStorageFile(`companies/${editing.id}.jpg`, compressedLogo);
      }

      const parsedDistance = Number(distance);
      const parsedLat = Number(lat);
      const parsedLng = Number(lng);

      const payload = {
        name,
        code,
        email,
        phone,
        address,
        distance:
          distance.trim() !== "" && Number.isFinite(parsedDistance)
            ? parsedDistance
            : 100,
        lat: lat.trim() !== "" && Number.isFinite(parsedLat) ? parsedLat : null,
        lng: lng.trim() !== "" && Number.isFinite(parsedLng) ? parsedLng : null,
        logo: finalLogo,
      };

      if (editing) {
        await updateCompany(editing.id, payload);
        toast.success(t("companyUpdated"));
      } else {
        const newId = await createCompany(user.uid, {
          ...payload,
          logo: compressedLogo ? null : payload.logo,
        });
        if (compressedLogo) {
          const url = await uploadStorageFile(`companies/${newId}.jpg`, compressedLogo);
          await updateCompany(newId, { ...payload, logo: url });
        }
        selectCompany(newId);
        toast.success(t("companyCreated"));
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteCompany(deleting.id);
      toast.success(t("companyRemoved"));
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const notProvidedLabel = t("notProvided");
  const radiusLabel = t("allowedRadius");
  const hasCoordinates = activeCompany?.lat != null && activeCompany?.lng != null;
  const telegramLinked = Boolean(
    telegramInfo?.chatId ||
      telegramInfo?.telegramName ||
      activeCompany?.chatId ||
      activeCompany?.telegramName,
  );
  const telegramDisplayName =
    telegramInfo?.telegramName ||
    activeCompany?.telegramName ||
    telegramInfo?.chatId ||
    activeCompany?.chatId ||
    t("notLinked");

  const activeBranchesCount = branches.filter((b) => b.isActive).length;
  const modalPreviewLogo = logoPreview ?? logoUrl;

  const profileRows: GroupedRowItem[] = activeCompany
    ? [
        {
          key: "name",
          label: t("companyName"),
          icon: Building2,
          value: (
            <span className="font-medium text-[var(--text-primary)]">
              {activeCompany.name || notProvidedLabel}
            </span>
          ),
        },
        {
          key: "code",
          label: t("companyCode"),
          icon: Hash,
          value: activeCompany.code ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[var(--link)] dark:text-[var(--link-dark)]">
              {activeCompany.code}
              <Copy className="h-3.5 w-3.5" />
            </span>
          ) : (
            notProvidedLabel
          ),
          onClick: activeCompany.code
            ? () => void copyText(activeCompany.code!, t("companyCode"))
            : undefined,
        },
        {
          key: "phone",
          label: t("phone"),
          icon: Phone,
          value: activeCompany.phone ? (
            <span className="text-[var(--link)] dark:text-[var(--link-dark)]">
              {activeCompany.phone}
            </span>
          ) : (
            notProvidedLabel
          ),
          externalHref: activeCompany.phone ? `tel:${activeCompany.phone}` : undefined,
        },
        {
          key: "email",
          label: t("email"),
          icon: Mail,
          value: activeCompany.email ? (
            <span className="text-[var(--link)] dark:text-[var(--link-dark)]">
              {activeCompany.email}
            </span>
          ) : (
            notProvidedLabel
          ),
          externalHref: activeCompany.email ? `mailto:${activeCompany.email}` : undefined,
        },
        {
          key: "address",
          label: t("address"),
          icon: MapPin,
          value: (
            <span className="whitespace-normal break-words">
              {activeCompany.address || notProvidedLabel}
            </span>
          ),
        },
      ]
    : [];

  const attendanceRows: GroupedRowItem[] = activeCompany
    ? [
        {
          key: "radius",
          label: radiusLabel,
          icon: Radar,
          value: (
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {activeCompany.distance ?? 100} m
            </span>
          ),
        },
        {
          key: "lat",
          label: t("latitude"),
          icon: Navigation,
          value: (
            <span className="font-mono tabular-nums">
              {activeCompany.lat != null ? activeCompany.lat.toFixed(6) : notProvidedLabel}
            </span>
          ),
        },
        {
          key: "lng",
          label: t("longitude"),
          icon: Navigation,
          value: (
            <span className="font-mono tabular-nums">
              {activeCompany.lng != null ? activeCompany.lng.toFixed(6) : notProvidedLabel}
            </span>
          ),
        },
        {
          key: "map",
          label: t("hqLocation"),
          icon: MapPin,
          value: (
            <span className="font-medium text-[var(--link)] dark:text-[var(--link-dark)]">
              {hasCoordinates ? t("openInMaps") : t("setLocation")}
            </span>
          ),
          externalHref: hasCoordinates
            ? `https://www.google.com/maps?q=${activeCompany.lat},${activeCompany.lng}`
            : undefined,
          onClick: !hasCoordinates ? () => openEdit(activeCompany) : undefined,
        },
      ]
    : [];

  const serviceRows: GroupedRowItem[] = activeCompany
    ? [
        {
          key: "subscription",
          label: t("subscriptionStatus"),
          icon: Crown,
          value: (
            <span
              className={cn(
                "tabular-nums",
                isExpired && "font-medium text-[#ff3b30] dark:text-[#ff453a]",
              )}
            >
              {activePlanName} ·{" "}
              {isExpired
                ? t("subscriptionExpired")
                : `${daysRemaining} ${t("daysRemaining")}`}
            </span>
          ),
          href: "/plan-subscription",
        },
        {
          key: "telegram",
          label: t("telegramService"),
          icon: Send,
          value: (
            <span className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  telegramLinked ? "bg-[#34c759]" : "bg-[var(--text-secondary)]/40",
                )}
              />
              <span>{telegramDisplayName}</span>
            </span>
          ),
          href: "/telegram-service",
        },
        {
          key: "qr",
          label: t("attendanceQr"),
          icon: QrCode,
          value: <span className="text-[var(--link)] dark:text-[var(--link-dark)]">{t("viewPrint")}</span>,
          href: "/company-qr",
        },
      ]
    : [];

  const metadataRows: GroupedRowItem[] = activeCompany
    ? [
        {
          key: "createdAt",
          label: t("createdAt"),
          icon: Calendar,
          value: formatDateDisplay(activeCompany.createdAt, lang),
        },
        {
          key: "updatedAt",
          label: t("lastUpdated"),
          icon: Clock,
          value: formatDateTimeDisplay(activeCompany.updatedAt, lang),
        },
        {
          key: "id",
          label: t("companyId"),
          icon: Hash,
          value: <span className="font-mono text-xs">{activeCompany.id}</span>,
          onClick: () => void copyText(activeCompany.id, t("companyId")),
        },
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("companyDetails")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("manageCompanySettings")}
          </p>
        </div>

        {companies.length === 0 && !loadingCompanies && (
          <AppleButton onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t("registerCompany")}
          </AppleButton>
        )}
      </div>

      {loadingCompanies && !activeCompany ? (
        <div className="flex justify-center py-20">
          <ChomnenhLoader />
        </div>
      ) : !activeCompany ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title={t("noCompanyFound")}
          subtitle={t("haventRegisteredCompany")}
          action={
            <AppleButton onClick={openCreate}>
              <Plus className="h-4 w-4" />
              {t("registerCompany")}
            </AppleButton>
          }
        />
      ) : (
        <>
          {/* Web Apple HIG Frosted-Glass Company Banner */}
          <div className="relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-5">
              <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                <button
                  type="button"
                  onClick={() => openEdit(activeCompany)}
                  className={cn(
                    "group relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[22px] ring-1 ring-black/0 transition-transform active:scale-95 dark:ring-white/15 cursor-pointer",
                    activeCompany.logo ? "bg-transparent" : "bg-[var(--brand)] text-white",
                  )}
                  title={t("updateCompany")}
                >
                  {activeCompany.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeCompany.logo}
                      alt={activeCompany.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Building2 className="h-9 w-9" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="h-5 w-5 text-white" />
                  </span>
                </button>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                      {activeCompany.name}
                    </h2>
                    <StatusBadge
                      label={isExpired ? t("subscriptionExpired") : t("statusActive")}
                      tone={isExpired ? "red" : "green"}
                    />
                    <StatusBadge label={activePlanName} tone="gold" />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                    {activeCompany.code && (
                      <button
                        type="button"
                        onClick={() => void copyText(activeCompany.code!, t("companyCode"))}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1 font-mono font-semibold text-[var(--link)] transition-colors hover:bg-black/[0.06] dark:text-[var(--link-dark)] dark:hover:bg-white/10 cursor-pointer"
                      >
                        <span>{activeCompany.code}</span>
                        <Copy className="h-3 w-3" />
                      </button>
                    )}
                    {activeCompany.address && (
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{activeCompany.address}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link href="/company-qr">
                  <AppleButton variant="secondary" size="sm">
                    <QrCode className="h-4 w-4" />
                    {t("attendanceQr")}
                  </AppleButton>
                </Link>
                {hasCoordinates && (
                  <a
                    href={`https://www.google.com/maps?q=${activeCompany.lat},${activeCompany.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <AppleButton variant="secondary" size="sm">
                      <MapPin className="h-4 w-4" />
                      {t("googleMaps")}
                    </AppleButton>
                  </a>
                )}
                <AppleButton size="sm" onClick={() => openEdit(activeCompany)}>
                  <Edit3 className="h-4 w-4" />
                  {t("edit")}
                </AppleButton>
              </div>
            </div>
          </div>

          {/* Balanced 12-Column Web Grid */}
          <div className="grid items-start gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <InsetGroupedSection title={t("companyProfile")} rows={profileRows} />

              <InsetGroupedSection
                title={t("attendanceSettings")}
                footer={t("radiusFooter")}
                rows={attendanceRows}
              />
            </div>

            <div className="space-y-6 lg:col-span-5">
              <section>
                <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {t("workspaceCapacity")}
                </h2>
                <GlassCard padding="none" className="divide-y apple-hairline overflow-hidden">
                  <QuotaRow
                    href="/employees"
                    icon={Users}
                    label={t("staff")}
                    current={staffCount}
                    limit={userLimit}
                    barColor={
                      staffCount >= userLimit
                        ? "bg-[#ff3b30]"
                        : "bg-[var(--link)] dark:bg-[var(--brand-fill-dark)]"
                    }
                  />
                  <QuotaRow
                    href="/branches"
                    icon={GitBranch}
                    label={t("branches")}
                    current={activeBranchesCount + 1}
                    limit={branchLimit}
                    suffix={t("activeCountParen", { count: activeBranchesCount })}
                    barColor="bg-[#34c759]"
                  />
                </GlassCard>
              </section>

              <InsetGroupedSection title={t("servicesIntegrations")} rows={serviceRows} />

              <InsetGroupedSection title={t("recordDetails")} rows={metadataRows} />
            </div>
          </div>

          {companies.length > 1 && (
            <section>
              <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {t("accountCompanies", { count: companies.length })}
              </h2>
              <GlassCard padding="none" className="divide-y apple-hairline overflow-hidden">
                {companies.map((c) => {
                  const isActive = c.id === activeCompany.id;
                  return (
                    <div
                      key={c.id}
                      className="flex min-h-[52px] items-center justify-between gap-3 px-5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl",
                            c.logo ? "bg-transparent" : "bg-[var(--brand)] text-white",
                          )}
                        >
                          {c.logo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={c.logo}
                              alt={c.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Building2 className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {c.name}
                            </p>
                            {isActive && <StatusBadge label={t("current")} tone="green" />}
                          </div>
                          <p className="text-xs font-mono text-[var(--text-secondary)]">
                            {c.code ?? "--"}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => selectCompany(c.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--link)] hover:underline dark:text-[var(--link-dark)] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {t("switch")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleting(c)}
                          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#ff3b30] cursor-pointer"
                          title={t("delete")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </GlassCard>
            </section>
          )}
        </>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `${t("updateCompany")} — ${editing.name}` : t("registerCompany")}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setModalOpen(false)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton onClick={handleSave} loading={saving}>
              {t("save")} {t("company")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div
              className={cn(
                "flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl",
                modalPreviewLogo ? "bg-transparent" : "bg-[var(--brand)] text-white",
              )}
            >
              {modalPreviewLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={modalPreviewLogo}
                  alt={name || t("companyLogo")}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Building2 className="h-7 w-7" />
              )}
            </div>
            <div className="space-y-1">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--link)] dark:text-[var(--link-dark)] hover:bg-black/[0.06] dark:hover:bg-white/10">
                <Camera className="h-3.5 w-3.5" />
                {logoFile ? logoFile.name : modalPreviewLogo ? t("changeLogo") : t("uploadLogo")}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => selectLogoFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {t("logoHint")}
              </p>
            </div>
          </div>

          <AppleInput
            label={t("companyName")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("egCompanyName")}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <AppleInput
              label={t("companyCode")}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t("autoIfEmpty")}
            />
            <AppleInput
              label={t("phone")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <AppleInput
            label={t("email")}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <AppleInput
            label={t("address")}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <AppleInput
              label={t("latitude")}
              value={lat}
              onChange={(e) => setLat(e.target.value)}
            />
            <AppleInput
              label={t("longitude")}
              value={lng}
              onChange={(e) => setLng(e.target.value)}
            />
            <AppleInput
              label={`${radiusLabel} (m)`}
              type="number"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AppleButton
              size="sm"
              variant="secondary"
              onClick={captureGps}
              loading={capturingGps}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {t("useCurrentGpsShort")}
            </AppleButton>
          </div>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title={t("deleteCompany")}
        message={t("deleteNameConfirm", { name: deleting?.name ?? "" })}
        confirmLabel={t("delete")}
        destructive
      />
    </div>
  );
}
