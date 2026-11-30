"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Copy,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchAttendancesByCompanyDateRange } from "@/lib/firebase/repositories/attendance";
import { fetchDepartments } from "@/lib/firebase/repositories/org";
import {
  deleteLoginDevice,
  subscribeLoginDevicesByUserIds,
} from "@/lib/firebase/repositories/loginDevice";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import {
  buildDeviceCollisionAnalysis,
  type AnalyzedLoginDevice,
} from "@/lib/domain/loginDevices";
import { cn, formatDateTimeDisplay } from "@/lib/utils/time";
import type { Attendance, Department, LoginDevice, Profile } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

function truncateCode(code?: string | null): string {
  const s = (code ?? "").trim();
  if (!s) return "--";
  if (s.length <= 14) return s;
  return `${s.slice(0, 8)}...${s.slice(-6)}`;
}

function LoginDevicesContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const { user, profile: myProfile } = useAuth();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [devices, setDevices] = useState<LoginDevice[]>([]);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [extraProfiles, setExtraProfiles] = useState<Record<string, Profile>>({});
  const [departments, setDepartments] = useState<Department[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);

  const [tab, setTab] = useState<"devices" | "scans">("devices");
  const [deviceFilter, setDeviceFilter] = useState<"conflict" | "all" | "changed" | "today">(
    "conflict",
  );
  const [scanFilter, setScanFilter] = useState<"conflict" | "all" | "today">("conflict");
  const [search, setSearch] = useState(
    () =>
      searchParams.get("user_name") ??
      searchParams.get("user") ??
      searchParams.get("device_code") ??
      searchParams.get("device") ??
      "",
  );

  const [selectedDevice, setSelectedDevice] = useState<AnalyzedLoginDevice | null>(null);
  const [deletingDevice, setDeletingDevice] = useState<LoginDevice | null>(null);

  const companyUserIds = useMemo(() => {
    const ids = new Set<string>();
    employees.forEach((e) => {
      if (e.employee.userId) ids.add(e.employee.userId);
    });
    if (user?.uid) ids.add(user.uid);
    if (activeCompany?.createdBy) ids.add(activeCompany.createdBy);
    return Array.from(ids);
  }, [employees, user, activeCompany]);

  const loadMetadataAndScans = async () => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    setLoading(true);
    try {
      const end = new Date();
      const start = new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
      const [emps, depts, atts] = await Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchDepartments(),
        fetchAttendancesByCompanyDateRange(companyId, start, end).catch(() => []),
      ]);
      const extraIds = [user?.uid ?? "", activeCompany.createdBy ?? ""].filter(
        (id) => id && !emps.some((e) => e.employee.userId === id),
      );
      const extraMap =
        extraIds.length > 0 ? await fetchProfilesByUserIds(extraIds) : {};
      setEmployees(emps);
      setDepartments(depts);
      setAttendances(atts);
      setExtraProfiles(extraMap);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void loadMetadataAndScans();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id]);

  useEffect(() => {
    if (companyUserIds.length === 0) {
      queueMicrotask(() => setDevices([]));
      return;
    }
    const unsub = subscribeLoginDevicesByUserIds(
      companyUserIds,
      (list) => setDevices(list),
      () => {},
    );
    return () => unsub();
  }, [companyUserIds]);

  const deptMap = useMemo(
    () => Object.fromEntries(departments.map((d) => [d.id, d.name])),
    [departments],
  );

  const userInfoMap = useMemo(() => {
    const map: Record<
      string,
      { name: string; staffId?: string | null; dept?: string; profileUrl?: string | null; email?: string | null; phone?: string | null }
    > = {};
    employees.forEach((e) => {
      if (!e.employee.userId) return;
      map[e.employee.userId] = {
        name: e.profile?.name ?? t("employee"),
        staffId: e.employee.staffId,
        dept: (e.employee.departmentId && deptMap[e.employee.departmentId]) || undefined,
        profileUrl: e.profile?.profileUrl,
        email: e.profile?.email,
        phone: e.profile?.phone,
      };
    });
    Object.entries(extraProfiles).forEach(([uid, p]) => {
      if (!map[uid]) {
        map[uid] = {
          name: p.name ?? p.email ?? t("admin"),
          profileUrl: p.profileUrl,
          email: p.email,
          phone: p.phone,
        };
      }
    });
    if (user?.uid && !map[user.uid]) {
      map[user.uid] = {
        name: myProfile?.name ?? user.displayName ?? t("admin"),
        profileUrl: myProfile?.profileUrl ?? user.photoURL,
        email: myProfile?.email ?? user.email,
        phone: myProfile?.phone ?? user.phoneNumber,
      };
    }
    return map;
  }, [employees, deptMap, extraProfiles, user, myProfile, t]);

  const summary = useMemo(
    () =>
      buildDeviceCollisionAnalysis({
        devices,
        attendances,
        allowedUserIds: companyUserIds,
      }),
    [devices, attendances, companyUserIds],
  );

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.analyzedDevices.filter((item) => {
      if (deviceFilter === "conflict" && !item.isSameDeviceConflict) return false;
      if (deviceFilter === "changed" && !item.hasDeviceChanged) return false;
      if (deviceFilter === "today" && !item.isTodayLogin) return false;

      if (q) {
        const uid = item.device.userId ?? "";
        const info = uid ? userInfoMap[uid] : undefined;
        const name = info?.name?.toLowerCase() ?? "";
        const staffId = info?.staffId?.toLowerCase() ?? "";
        const code = item.device.currentDeviceCode?.toLowerCase() ?? "";
        const oldCode = item.device.oldDeviceCode?.toLowerCase() ?? "";
        const dName = item.device.currentDeviceName?.toLowerCase() ?? "";
        if (
          !name.includes(q) &&
          !staffId.includes(q) &&
          !code.includes(q) &&
          !oldCode.includes(q) &&
          !dName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [summary.analyzedDevices, deviceFilter, search, userInfoMap]);

  const filteredScans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.analyzedScans.filter((item) => {
      if (scanFilter === "conflict" && !item.isSameDeviceConflict) return false;
      if (scanFilter === "today" && !item.isTodayScan) return false;

      if (q) {
        const uid = item.attendance.userId ?? "";
        const info = uid ? userInfoMap[uid] : undefined;
        const name = info?.name?.toLowerCase() ?? "";
        const staffId = info?.staffId?.toLowerCase() ?? "";
        const code = item.deviceCode.toLowerCase();
        if (!name.includes(q) && !staffId.includes(q) && !code.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [summary.analyzedScans, scanFilter, search, userInfoMap]);

  const copyCode = async (value?: string | null) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("deviceCodeCopied"));
    } catch {
      toast.error(t("copyFailedShort"));
    }
  };

  const confirmDelete = async () => {
    if (!deletingDevice) return;
    try {
      await deleteLoginDevice(deletingDevice.id);
      toast.success(t("deviceRemoved"));
      setDeletingDevice(null);
      setSelectedDevice(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("ldTitle")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("ldSubtitle")}
          </p>
        </div>
        <AppleButton
          variant="secondary"
          size="sm"
          onClick={loadMetadataAndScans}
          loading={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("refresh")}
        </AppleButton>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {tab === "devices" ? (
          <>
            <GlassCard className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {t("ldConflictingAccounts")}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#ff3b30]">
                  {summary.sharedDeviceConflictsCount}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {t("ldLoginsToday", { logins: summary.todayLoginsCount, switches: summary.changedDevicesCount })}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ff3b30]/12 text-[#ff3b30]">
                <Users className="h-5 w-5" />
              </div>
            </GlassCard>

            <GlassCard className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {t("ldSharedDevices")}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#ff9f0a]">
                  {summary.sharedDevicesCount}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {t("ldAccountsTracked", { count: summary.analyzedDevices.length })}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ff9f0a]/15 text-[#ff9f0a]">
                <Smartphone className="h-5 w-5" />
              </div>
            </GlassCard>
          </>
        ) : (
          <>
            <GlassCard className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {t("ldConflictingScans")}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#ff3b30]">
                  {summary.conflictingScansCount}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {t("ldScansChecked", { count: summary.analyzedScans.length })}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ff3b30]/12 text-[#ff3b30]">
                <ShieldAlert className="h-5 w-5" />
              </div>
            </GlassCard>

            <GlassCard className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {t("ldSharedToday")}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#ff9f0a]">
                  {summary.sharedScanDevicesTodayCount}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {t("ldSharedTodaySub")}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ff9f0a]/15 text-[#ff9f0a]">
                <Smartphone className="h-5 w-5" />
              </div>
            </GlassCard>
          </>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "devices",
              label: t("ldMultiUser"),
              count: summary.sharedDeviceConflictsCount,
            },
            {
              value: "scans",
              label: t("attendanceScanConflicts"),
              count: summary.conflictingScansCount,
            },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          {tab === "devices" ? (
            <SegmentedControl
              value={deviceFilter}
              onChange={setDeviceFilter}
              options={[
                { value: "conflict", label: t("conflicts"), count: summary.sharedDeviceConflictsCount },
                { value: "all", label: t("all"), count: summary.analyzedDevices.length },
                { value: "changed", label: t("switched"), count: summary.changedDevicesCount },
                { value: "today", label: t("today"), count: summary.todayLoginsCount },
              ]}
            />
          ) : (
            <SegmentedControl
              value={scanFilter}
              onChange={setScanFilter}
              options={[
                { value: "conflict", label: t("conflicts"), count: summary.conflictingScansCount },
                { value: "all", label: t("all"), count: summary.analyzedScans.length },
                {
                  value: "today",
                  label: t("today"),
                  count: summary.analyzedScans.filter((s) => s.isTodayScan).length,
                },
              ]}
            />
          )}

          <div className="w-full sm:w-64">
            <AppleInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("ldSearch")}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : tab === "scans" ? (
        filteredScans.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert className="h-6 w-6 text-[#34c759]" />}
            title={t("ldZeroScanConflicts")}
            subtitle={t("ldZeroScanConflictsSub")}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredScans.slice(0, 80).map((item) => {
              const info = item.attendance.userId
                ? userInfoMap[item.attendance.userId]
                : undefined;
              const sharedNames = item.conflictingUserIds
                .map((uid) => userInfoMap[uid]?.name ?? uid)
                .filter(Boolean);
              return (
                <GlassCard
                  key={item.attendance.id}
                  className={cn(
                    "space-y-3 text-xs",
                    item.isSameDeviceConflict && "ring-1 ring-[#ff3b30]/35",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <ProfileAvatar
                        src={info?.profileUrl}
                        name={info?.name ?? "Employee"}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {info?.name ?? item.attendance.userId}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-secondary)]">
                          {info?.staffId ? `#${info.staffId}` : ""}
                          {info?.dept ? ` · ${info.dept}` : ""}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      label={item.isSameDeviceConflict ? t("sharedDevice") : t("singleUser")}
                      tone={item.isSameDeviceConflict ? "red" : "green"}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
                    <span className="font-mono text-[11px] text-[var(--text-primary)]">
                      {truncateCode(item.deviceCode)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyCode(item.deviceCode)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#007aff] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {t("copyId")}
                    </button>
                  </div>

                  {sharedNames.length > 0 && (
                    <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-[11px] font-medium text-[#c62218] dark:text-[#ff6961]">
                      {t("ldAlsoScanned", { date: item.dateYmd, names: sharedNames.join(", ") })}
                    </p>
                  )}

                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {t("ldScannedAt", { time: formatDateTimeDisplay(item.attendance.timeIn ?? item.attendance.createdAt, lang) })}
                  </p>
                </GlassCard>
              );
            })}
          </div>
        )
      ) : filteredDevices.length === 0 ? (
        <EmptyState
          icon={<Smartphone className="h-6 w-6 text-[#34c759]" />}
          title={deviceFilter === "conflict" ? t("ldZeroDeviceConflicts") : t("ldNoDevices")}
          subtitle={
            deviceFilter === "conflict"
              ? t("ldZeroDeviceConflictsSub")
              : t("ldNoDevicesSub")
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredDevices.map((item) => {
            const d = item.device;
            const info = d.userId ? userInfoMap[d.userId] : undefined;
            const sharedNames = item.conflictingUserIds
              .map((uid) => userInfoMap[uid]?.name ?? uid)
              .filter(Boolean);
            return (
              <GlassCard
                key={d.id}
                interactive
                onClick={() => setSelectedDevice(item)}
                className={cn(
                  "space-y-3 text-xs",
                  item.isSameDeviceConflict && "ring-1 ring-[#ff3b30]/40",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ProfileAvatar
                      src={info?.profileUrl}
                      name={info?.name ?? "User"}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {info?.name ?? d.userId ?? t("user")}
                      </h3>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {info?.staffId ? `#${info.staffId} · ` : ""}
                        {d.currentDeviceName || t("device")}
                      </p>
                    </div>
                  </div>
                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {item.isSameDeviceConflict ? (
                      <StatusBadge label={t("sharedCount", { count: sharedNames.length + 1 })} tone="red" />
                    ) : item.hasDeviceChanged ? (
                      <StatusBadge label={t("switched")} tone="orange" />
                    ) : (
                      <StatusBadge label={t("verified")} tone="green" />
                    )}
                    <button
                      type="button"
                      onClick={() => setDeletingDevice(d)}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#ff3b30] cursor-pointer"
                      title={t("unbindDevice")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="font-mono text-[11px] text-[var(--text-primary)]">
                    {truncateCode(d.currentDeviceCode)}
                  </span>
                  {d.currentDeviceCode && (
                    <button
                      type="button"
                      onClick={() => void copyCode(d.currentDeviceCode)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#007aff] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {t("copy")}
                    </button>
                  )}
                </div>

                {sharedNames.length > 0 && (
                  <p className="rounded-xl bg-[#ff3b30]/10 px-3 py-2 text-[11px] font-medium text-[#c62218] dark:text-[#ff6961]">
                    {t("sharedWith", { names: sharedNames.join(", ") })}
                  </p>
                )}

                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {t("lastLoginValue", { time: formatDateTimeDisplay(d.loginAt, lang) })}
                </p>
              </GlassCard>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={Boolean(selectedDevice)}
        onClose={() => setSelectedDevice(null)}
        title={t("deviceBindingDetails")}
        footer={
          selectedDevice && (
            <>
              <AppleButton
                variant="danger"
                onClick={() => setDeletingDevice(selectedDevice.device)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("unbindDeviceBtn")}
              </AppleButton>
              <AppleButton variant="secondary" onClick={() => setSelectedDevice(null)}>
                {t("close")}
              </AppleButton>
            </>
          )
        }
      >
        {selectedDevice && (() => {
          const d = selectedDevice.device;
          const info = d.userId ? userInfoMap[d.userId] : undefined;
          const sharedNames = selectedDevice.conflictingUserIds
            .map((uid) => userInfoMap[uid]?.name ?? uid)
            .filter(Boolean);
          return (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-3">
                <ProfileAvatar src={info?.profileUrl} name={info?.name} size="lg" />
                <div>
                  <p className="text-base font-bold text-[var(--text-primary)]">
                    {info?.name ?? d.userId}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {info?.email ?? info?.phone ?? ""}
                    {info?.dept ? ` · ${info.dept}` : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-4">
                <p>
                  <strong>{t("currentDevice")}</strong> {d.currentDeviceName ?? "--"}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono break-all">
                    <strong>{t("currentId")}</strong> {d.currentDeviceCode ?? "--"}
                  </span>
                  {d.currentDeviceCode && (
                    <button
                      type="button"
                      onClick={() => void copyCode(d.currentDeviceCode)}
                      className="shrink-0 font-semibold text-[#007aff] cursor-pointer"
                    >
                      {t("copy")}
                    </button>
                  )}
                </div>
                {d.oldDeviceCode && (
                  <p className="font-mono break-all text-[#b86700] dark:text-[#ffb340]">
                    <strong>{t("previous")}</strong> {d.oldDeviceName ?? ""} ({d.oldDeviceCode})
                  </p>
                )}
                <p>
                  <strong>{t("lastLogin")}</strong> {formatDateTimeDisplay(d.loginAt, lang)}
                </p>
              </div>

              {sharedNames.length > 0 && (
                <div className="rounded-2xl border border-[#ff3b30]/25 bg-[#ff3b30]/10 p-3.5 text-[#c62218] dark:text-[#ff6961]">
                  <p className="font-semibold">{t("sameDeviceConflict")}</p>
                  <p className="mt-1">{t("alsoBoundTo", { names: sharedNames.join(", ") })}</p>
                </div>
              )}
            </div>
          );
        })()}
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deletingDevice)}
        onClose={() => setDeletingDevice(null)}
        onConfirm={confirmDelete}
        title={t("unbindLoginDevice")}
        message={t("unbindConfirm")}
        confirmLabel={t("unbind")}
        destructive
      />
    </div>
  );
}

export default function LoginDevicesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      }
    >
      <LoginDevicesContent />
    </Suspense>
  );
}
