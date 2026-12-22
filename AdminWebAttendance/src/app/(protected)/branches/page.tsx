"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Crosshair,
  Edit3,
  GitBranch,
  ImagePlus,
  Info,
  MapPin,
  Plus,
  QrCode,
  Radar,
  RefreshCw,
  Store,
  Trash2,
  Users,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  createBranchCF,
  fetchAllCompanyBranchMembers,
  fetchBranchesForCompany,
  setBranchActiveCF,
  updateBranchCF,
} from "@/lib/firebase/repositories/branch";
import { ApiRejectedError } from "@/lib/api/client";
import { uploadStorageFile } from "@/lib/firebase/repositories/helpers";
import { compressImageFile } from "@/lib/utils/image";
import type { Branch } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

export default function BranchesPage() {
  const toast = useToast();
  const { activeCompany, branchLimit } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [distance, setDistance] = useState("100");
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const photoPreview = useMemo(
    () => (photoFile ? URL.createObjectURL(photoFile) : null),
    [photoFile],
  );
  useEffect(
    () => () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    },
    [photoPreview],
  );

  const shownPhoto =
    photoPreview ?? (removePhoto ? null : editing?.imageUrl ?? null);

  const load = async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      const [bList, membersByBranch] = await Promise.all([
        fetchBranchesForCompany(activeCompany.id),
        fetchAllCompanyBranchMembers(activeCompany.id),
      ]);
      setBranches(bList);
      setMemberCounts(
        Object.fromEntries(
          Object.entries(membersByBranch).map(([k, v]) => [k, v.length]),
        ),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setAddress("");
    setLat("");
    setLng("");
    setDistance("100");
    setPhotoFile(null);
    setRemovePhoto(false);
    setModalOpen(true);
  };

  const openEdit = (b: Branch) => {
    setEditing(b);
    setName(b.name);
    setAddress(b.address ?? "");
    setLat(b.lat !== null && b.lat !== undefined ? String(b.lat) : "");
    setLng(b.lng !== null && b.lng !== undefined ? String(b.lng) : "");
    setDistance(b.distance ? String(b.distance) : "100");
    setPhotoFile(null);
    setRemovePhoto(false);
    setModalOpen(true);
  };

  const captureCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.warning(t("geoNotSupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        toast.success(t("gpsCaptured"));
      },
      (err) => {
        toast.error(err.message);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSave = async () => {
    if (!activeCompany?.id || !name.trim()) {
      toast.warning(t("branchNameRequired"));
      return;
    }
    const latTrim = lat.trim();
    const lngTrim = lng.trim();
    let parsedLat: number | null = null;
    let parsedLng: number | null = null;
    if (latTrim || lngTrim) {
      if (!latTrim || !lngTrim) {
        toast.warning(t("latLngBoth"));
        return;
      }
      parsedLat = Number(latTrim);
      parsedLng = Number(lngTrim);
      if (
        !Number.isFinite(parsedLat) ||
        parsedLat < -90 ||
        parsedLat > 90 ||
        !Number.isFinite(parsedLng) ||
        parsedLng < -180 ||
        parsedLng > 180
      ) {
        toast.warning(t("latLngInvalid"));
        return;
      }
    }
    const parsedDist = distance.trim() ? Number(distance) : 100;
    if (!Number.isFinite(parsedDist) || parsedDist < 10 || parsedDist > 5000) {
      toast.warning(t("radiusRange"));
      return;
    }
    setSaving(true);
    try {
      let imageUrl: string | undefined;
      if (photoFile) {
        const compressed = await compressImageFile(photoFile, 1280);
        // Storage rules allow the owner to write branches/{companyId}/*.
        imageUrl = await uploadStorageFile(
          `branches/${activeCompany.id}/${Date.now()}.jpg`,
          compressed,
        );
      } else if (removePhoto && editing) {
        imageUrl = "";
      }
      const payload = {
        companyId: activeCompany.id,
        branchId: editing?.id,
        name,
        address,
        imageUrl,
        lat: parsedLat,
        lng: parsedLng,
        distance: Math.round(parsedDist),
        lang,
      };
      if (editing) {
        await updateBranchCF(payload);
        toast.success(t("branchUpdated"));
      } else {
        await createBranchCF(payload);
        toast.success(t("branchCreated"));
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (b: Branch) => {
    if (!activeCompany?.id) return;
    try {
      await setBranchActiveCF(activeCompany.id, b.id, !b.isActive, lang);
      toast.success(b.isActive ? t("branchDeactivated") : t("branchActivated"));
      await load();
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    }
  };

    return (
    <div className="space-y-6">
      {(() => {
        const activeBranchesCount = branches.filter((b) => b.isActive).length;
        const usedBranchSlots = activeBranchesCount + 1;
        const atBranchLimit = usedBranchSlots >= branchLimit;
        return (
          <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("branches")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("branchSubtitle", { count: usedBranchSlots, limit: branchLimit })}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
          </AppleButton>
          <AppleButton onClick={openCreate} disabled={atBranchLimit}>
            <Plus className="h-4 w-4" />
            {t("addBranch")}
          </AppleButton>
        </div>
      </div>

      <GlassCard padding="sm" className="flex flex-wrap items-center justify-between gap-3 bg-[var(--link)]/5 border-[var(--link)]/20">
        <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
          <Info className="h-4 w-4 shrink-0 text-[var(--link)]" />
          <span>
            {t("branchHelp")}
          </span>
        </div>
        <StatusBadge
          label={t("activeOfLimit", { count: usedBranchSlots, limit: branchLimit })}
          tone={atBranchLimit ? "orange" : "blue"}
        />
      </GlassCard>
          </>
        );
      })()}

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : branches.length === 0 ? (
        <EmptyState
          icon={<GitBranch className="h-6 w-6" />}
          title={t("noBranches")}
          subtitle={t("noBranchesSub")}
          action={<AppleButton onClick={openCreate}>{t("addBranch")}</AppleButton>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {branches.map((b) => (
            <GlassCard
              key={b.id}
              padding="none"
              className="group flex flex-col overflow-hidden"
            >
              <div className="relative h-40 w-full overflow-hidden">
                {b.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={b.imageUrl}
                    alt={b.name}
                    className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${b.isActive ? "" : "opacity-45 grayscale"}`}
                  />
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1a2b4c] to-[#264653] ${b.isActive ? "" : "opacity-45"}`}
                  >
                    <Store className="h-12 w-12 text-[#c6a033]/85" />
                  </div>
                )}
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/45 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white backdrop-blur">
                  <span
                    className={`h-2 w-2 rounded-full ${b.isActive ? "bg-[#34c759]" : "bg-gray-400"}`}
                  />
                  {b.isActive ? t("statusActive") : t("statusInactive")}
                </span>
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  title={t("editBranch")}
                  className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/60"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="truncate text-base font-bold text-[var(--text-primary)]">
                    {b.name}
                  </h3>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={b.isActive}
                    title={b.isActive ? t("disable") : t("enable")}
                    onClick={() => handleToggleActive(b)}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${b.isActive ? "bg-[var(--accent-gold)]/40" : "bg-[var(--bg-subtle)]"}`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full shadow transition-all ${b.isActive ? "left-6 bg-[var(--accent-gold)]" : "left-1 bg-gray-400"}`}
                    />
                  </button>
                </div>
                <p className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
                  <span className={b.address ? "" : "italic"}>
                    {b.address || t("noAddressTap")}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-gold)]/15 px-2.5 py-1 text-xs font-semibold text-[var(--accent-gold)] tabular-nums">
                    <Radar className="h-3.5 w-3.5" />
                    {b.lat != null && b.lng != null
                      ? t("radiusPill", { radius: b.distance ?? 50 })
                      : t("usesHqLocation")}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--link)]/12 px-2.5 py-1 text-xs font-semibold text-[var(--link)] tabular-nums">
                    <Users className="h-3.5 w-3.5" />
                    {t("assignedStaff", { count: memberCounts[b.id] ?? 0 })}
                  </span>
                  {b.blockedByLimit && (
                    <StatusBadge label={t("overLimit")} tone="red" />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 border-t apple-hairline">
                {b.isActive ? (
                  <Link
                    href={`/branches/${b.id}/qr`}
                    className="flex items-center justify-center gap-2 py-3 text-sm font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--bg-subtle)]"
                  >
                    <QrCode className="h-4 w-4" />
                    QR
                  </Link>
                ) : (
                  <span
                    title={t("activateForQr")}
                    className="flex cursor-not-allowed items-center justify-center gap-2 py-3 text-sm font-semibold text-[var(--text-secondary)] opacity-50"
                  >
                    <QrCode className="h-4 w-4" />
                    QR
                  </span>
                )}
                <Link
                  href={`/branches/${b.id}/members`}
                  className="flex items-center justify-center gap-2 border-l apple-hairline py-3 text-sm font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--bg-subtle)]"
                >
                  <Users className="h-4 w-4" />
                  {t("members")}
                </Link>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("editBranch") : t("addBranch")}
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setModalOpen(false)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton onClick={handleSave} loading={saving}>
              {t("saveBranch")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              {t("branchPhoto")}
            </p>
            <div className="relative h-40 w-full overflow-hidden rounded-2xl bg-[var(--bg-subtle)]">
              <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2">
                {shownPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={shownPhoto}
                    alt={t("branchPhoto")}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <ImagePlus className="h-8 w-8 text-[var(--accent-gold)]" />
                    <span className="text-sm font-semibold text-[var(--text-secondary)]">
                      {t("addBranchPhoto")}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {t("branchPhotoHint")}
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setPhotoFile(f);
                      setRemovePhoto(false);
                    }
                    e.target.value = "";
                  }}
                />
              </label>
              {shownPhoto && (
                <button
                  type="button"
                  title={t("removePhoto")}
                  onClick={() => {
                    setPhotoFile(null);
                    setRemovePhoto(true);
                  }}
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/70"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <AppleInput
            label={t("branchName")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("egBranchName")}
          />
          <AppleInput
            label={t("address")}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t("egAddress")}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <AppleInput
              label={t("latitude")}
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="11.5564"
            />
            <AppleInput
              label={t("longitude")}
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="104.9282"
            />
            <AppleInput
              label={t("radiusMeters")}
              type="number"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={captureCurrentLocation}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {t("useCurrentGps")}
            </AppleButton>
            {activeCompany?.lat && activeCompany?.lng && (
              <AppleButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLat(String(activeCompany.lat));
                  setLng(String(activeCompany.lng));
                  toast.info(t("hqLoaded"));
                }}
              >
                <MapPin className="h-3.5 w-3.5" />
                {t("useHqCoords")}
              </AppleButton>
            )}
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}
