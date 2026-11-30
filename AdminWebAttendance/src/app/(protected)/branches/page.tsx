"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Crosshair,
  Edit3,
  GitBranch,
  Info,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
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
import type { Branch } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";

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
    setModalOpen(true);
  };

  const openEdit = (b: Branch) => {
    setEditing(b);
    setName(b.name);
    setAddress(b.address ?? "");
    setLat(b.lat !== null && b.lat !== undefined ? String(b.lat) : "");
    setLng(b.lng !== null && b.lng !== undefined ? String(b.lng) : "");
    setDistance(b.distance ? String(b.distance) : "100");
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
      const payload = {
        companyId: activeCompany.id,
        branchId: editing?.id,
        name,
        address,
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

      <GlassCard padding="sm" className="flex flex-wrap items-center justify-between gap-3 bg-[#007aff]/5 border-[#007aff]/20">
        <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
          <Info className="h-4 w-4 shrink-0 text-[#007aff]" />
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
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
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
            <GlassCard key={b.id} className="flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    {b.name}
                  </h3>
                  <div className="flex items-center gap-1">
                    {b.blockedByLimit && (
                      <StatusBadge label={t("overLimit")} tone="red" />
                    )}
                    <StatusBadge
                      label={b.isActive ? t("statusActive") : t("statusInactive")}
                      tone={b.isActive ? "green" : "neutral"}
                    />
                  </div>
                </div>
                <p className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{b.address || t("noAddress")}</span>
                </p>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {t("branchRadiusLine", { radius: b.distance ?? 50, count: memberCounts[b.id] ?? 0 })}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t apple-hairline pt-3">
                <div className="flex items-center gap-1.5">
                  {b.isActive ? (
                    <Link href={`/branches/${b.id}/qr`}>
                      <AppleButton variant="secondary" size="sm">
                        <QrCode className="h-3.5 w-3.5" />
                        QR
                      </AppleButton>
                    </Link>
                  ) : (
                    <AppleButton
                      variant="secondary"
                      size="sm"
                      disabled
                      title={t("activateForQr")}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR
                    </AppleButton>
                  )}
                  <Link href={`/branches/${b.id}/members`}>
                    <AppleButton variant="secondary" size="sm">
                      <Users className="h-3.5 w-3.5" />
                      {t("members")}
                    </AppleButton>
                  </Link>
                </div>

                <div className="flex items-center gap-1.5">
                  <AppleButton
                    variant="ghost"
                    size="sm"
                    onClick={() => openEdit(b)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </AppleButton>
                  <AppleButton
                    variant="secondary"
                    size="sm"
                    onClick={() => handleToggleActive(b)}
                  >
                    {b.isActive ? t("disable") : t("enable")}
                  </AppleButton>
                </div>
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
