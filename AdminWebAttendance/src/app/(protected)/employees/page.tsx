"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Crown,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchEmployeesWithProfiles,
  fetchTopEmployeesOfMonth,
  type EmployeeWithProfile,
  type TopEmployeePeriod,
} from "@/lib/firebase/repositories/employee";
import {
  approveJoinRequest,
  fetchJoinRequests,
  markJoinRequestSeen,
  rejectJoinRequest,
} from "@/lib/firebase/repositories/join";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import { fetchDepartments, fetchPositions } from "@/lib/firebase/repositories/org";
import { formatDateTimeDisplay } from "@/lib/utils/time";
import type { Department, JoinRequest, Position, Profile } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModalSheet } from "@/components/ui/ModalSheet";

function EmployeesContent() {
  const searchParams = useSearchParams();
  const toast = useToast();
  const { activeCompany, userLimit } = useCompany();
  const { lang, t } = useI18n();

  const initialTab = searchParams.get("tab") === "joins" ? "joins" : "employees";
  const [tab, setTab] = useState<"employees" | "joins">(initialTab);
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [joins, setJoins] = useState<JoinRequest[]>([]);
  const [joinProfiles, setJoinProfiles] = useState<Record<string, Profile>>({});
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [topScores, setTopScores] = useState<Record<string, number>>({});

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [starPeriod, setStarPeriod] = useState<TopEmployeePeriod>("this_month");

  // Join approval modal state
  const [approvingJoin, setApprovingJoin] = useState<JoinRequest | null>(null);
  const [joinDeptId, setJoinDeptId] = useState("");
  const [joinPosId, setJoinPosId] = useState("");
  const [joinStaffId, setJoinStaffId] = useState("");
  const [busyJoin, setBusyJoin] = useState(false);

  const load = async (targetPeriod: TopEmployeePeriod = starPeriod) => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    setLoading(true);
    try {
      const [emps, joinList, depts, poss, scores] = await Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchJoinRequests(companyId),
        fetchDepartments(),
        fetchPositions(),
        fetchTopEmployeesOfMonth(companyId, targetPeriod),
      ]);
      const pMap = await fetchProfilesByUserIds(
        joinList.map((j) => j.userId ?? "").filter(Boolean),
      );
      setEmployees(emps);
      setJoins(joinList);
      setJoinProfiles(pMap);
      setDepartments(depts);
      setPositions(poss);
      setTopScores(Object.fromEntries(scores.map((s) => [s.id, s.rateStar])));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void load(starPeriod);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.id, starPeriod]);

  const deptMap = useMemo(
    () => Object.fromEntries(departments.map((d) => [d.id, d.name ?? ""])),
    [departments],
  );
  const posMap = useMemo(
    () => Object.fromEntries(positions.map((p) => [p.id, p.name ?? ""])),
    [positions],
  );

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (deptFilter && e.employee.departmentId !== deptFilter) return false;
      if (statusFilter === "active" && !e.employee.isActive) return false;
      if (statusFilter === "inactive" && e.employee.isActive) return false;
      if (q) {
        const name = e.profile?.name?.toLowerCase() ?? "";
        const staffId = e.employee.staffId?.toLowerCase() ?? "";
        const phone = e.profile?.phone?.toLowerCase() ?? "";
        const email = e.profile?.email?.toLowerCase() ?? "";
        if (
          !name.includes(q) &&
          !staffId.includes(q) &&
          !phone.includes(q) &&
          !email.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [employees, deptFilter, statusFilter, search]);

  const pendingJoinCount = joins.filter((j) => j.status === "pending").length;
  const seatPct = Math.min(100, Math.round((employees.length / Math.max(userLimit, 1)) * 100));

  const handleConfirmApproveJoin = async () => {
    if (!approvingJoin) return;
    setBusyJoin(true);
    try {
      const res = await approveJoinRequest({
        join: approvingJoin,
        userLimit,
        departmentId: joinDeptId || null,
        positionId: joinPosId || null,
        staffId: joinStaffId.trim() || null,
      });
      toast.success(
        res.reactivated
          ? t("reqJoinReactivated")
          : t("reqJoinAdded"),
      );
      setApprovingJoin(null);
      setJoinDeptId("");
      setJoinPosId("");
      setJoinStaffId("");
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith("LIMIT_REACHED:")) {
        toast.error(
          t("reqSeatLimit", { limit: msg.replace("LIMIT_REACHED:", "") }),
        );
      } else {
        toast.error(msg);
      }
    } finally {
      setBusyJoin(false);
    }
  };

  const handleRejectJoin = async (join: JoinRequest) => {
    try {
      await rejectJoinRequest(join);
      toast.info(t("reqJoinRejected"));
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("employees")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("empSubtitle")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/company-qr">
            <AppleButton variant="primary" size="sm">
              <UserPlus className="h-3.5 w-3.5" />
              {t("inviteViaQr")}
            </AppleButton>
          </Link>
          <AppleButton variant="secondary" size="sm" onClick={() => load()} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t("refresh")}
          </AppleButton>
        </div>
      </div>

      {/* Seat Quota Progress */}
      <GlassCard padding="sm" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Crown className="h-5 w-5 text-[#C6A033]" />
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {t("seatUsage", { used: employees.length, limit: userLimit })}
            </p>
            <div className="mt-1 h-2 w-48 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className={`h-full rounded-full ${
                  employees.length >= userLimit
                    ? "bg-[#ff3b30]"
                    : "bg-[#1A2B4C] dark:bg-[#0a84ff]"
                }`}
                style={{ width: `${seatPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {tab === "employees" && (
            <SegmentedControl
              value={starPeriod}
              onChange={(val) => setStarPeriod(val)}
              options={[
                { value: "this_month", label: t("thisMonth") },
                { value: "last_month", label: t("lastMonth") },
              ]}
            />
          )}
          <SegmentedControl
            value={tab}
            onChange={(val) => {
              setTab(val);
              if (val === "joins") {
                joins
                  .filter((j) => !j.seen)
                  .forEach((j) => {
                    void markJoinRequestSeen(j.id);
                  });
              }
            }}
            options={[
              { value: "employees", label: t("employees"), count: employees.length },
              { value: "joins", label: t("joinRequests"), count: pendingJoinCount },
            ]}
          />
        </div>
      </GlassCard>

      {tab === "employees" ? (
        <div className="space-y-4">
          <GlassCard padding="sm" className="grid gap-3 md:grid-cols-12 items-end">
            <div className="md:col-span-5">
              <AppleInput
                label={t("search")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("searchNameStaffEmailPhone")}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <div className="md:col-span-4">
              <AppleSelect
                label={t("department")}
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
              >
                <option value="">{t("allDepartments")}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </AppleSelect>
            </div>
            <div className="md:col-span-3">
              <AppleSelect
                label={t("status")}
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | "active" | "inactive")
                }
              >
                <option value="all">{t("allStatuses")}</option>
                <option value="active">{t("activeOnly")}</option>
                <option value="inactive">{t("inactiveOnly")}</option>
              </AppleSelect>
            </div>
          </GlassCard>

          {loading ? (
            <div className="flex justify-center py-16">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
            </div>
          ) : filteredEmployees.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title={t("noData")}
              subtitle={t("empNoDataSub")}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredEmployees.map((item) => {
                const name = item.profile?.name ?? t("employee");
                const dept =
                  (item.employee.departmentId && deptMap[item.employee.departmentId]) ||
                  t("unassigned");
                const pos =
                  (item.employee.positionId && posMap[item.employee.positionId]) || "";
                const star = topScores[item.employee.id];
                return (
                  <Link key={item.employee.id} href={`/employees/${item.employee.id}`}>
                    <GlassCard interactive className="h-full space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full ${
                              item.profile?.profileUrl
                                ? "bg-transparent"
                                : "bg-[#1A2B4C] text-xs font-bold text-white"
                            }`}
                          >
                            {item.profile?.profileUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.profile.profileUrl}
                                alt={name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                              {name}
                            </p>
                            <p className="truncate text-xs text-[var(--text-secondary)]">
                              {item.employee.staffId ? `#${item.employee.staffId}` : item.profile?.phone ?? item.profile?.email ?? ""}
                            </p>
                          </div>
                        </div>
                        <StatusBadge
                          label={item.employee.isActive ? t("statusActive") : t("statusInactive")}
                          tone={item.employee.isActive ? "green" : "red"}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t apple-hairline pt-2.5 text-xs text-[var(--text-secondary)]">
                        <span className="truncate">
                          {dept}
                          {pos ? ` · ${pos}` : ""}
                        </span>
                        {star !== undefined && (
                          <StatusBadge label={`★ ${star.toFixed(1)}`} tone="gold" />
                        )}
                      </div>
                    </GlassCard>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : joins.length === 0 ? (
        <EmptyState
          icon={<UserPlus className="h-6 w-6" />}
          title={t("reqNoJoins")}
          subtitle={t("empNoJoinsSub")}
        />
      ) : (
        <div className="space-y-3">
          {joins.map((j) => {
            const p = j.userId ? joinProfiles[j.userId] : undefined;
            const isPending = j.status === "pending";
            return (
              <GlassCard
                key={j.id}
                className="flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {p?.name ?? j.userId ?? t("applicant")}
                    </h3>
                    <StatusBadge label={j.status} />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {p?.phone ?? p?.email ?? ""} · {t("requestedOn")}{" "}
                    {formatDateTimeDisplay(j.createdAt, lang)}
                  </p>
                  {j.reason && (
                    <p className="text-xs text-[var(--text-primary)]/90">{j.reason}</p>
                  )}
                </div>

                {isPending && (
                  <div className="flex items-center gap-2">
                    <AppleButton
                      size="sm"
                      variant="danger"
                      onClick={() => handleRejectJoin(j)}
                    >
                      <X className="h-3.5 w-3.5" />
                      {t("reject")}
                    </AppleButton>
                    <AppleButton
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        if (!j.seen) void markJoinRequestSeen(j.id);
                        setApprovingJoin(j);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t("approve")}
                    </AppleButton>
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Join Approval Modal */}
      <ModalSheet
        open={Boolean(approvingJoin)}
        onClose={() => setApprovingJoin(null)}
        title={t("reqApproveJoin")}
        subtitle={
          approvingJoin?.userId
            ? joinProfiles[approvingJoin.userId]?.name ?? t("applicant")
            : ""
        }
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setApprovingJoin(null)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton loading={busyJoin} onClick={handleConfirmApproveJoin}>
              {t("reqApproveAdd")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <AppleInput
            label={t("staffIdOptional")}
            value={joinStaffId}
            onChange={(e) => setJoinStaffId(e.target.value)}
            placeholder={t("egStaffId")}
          />
          <AppleSelect
            label={t("department")}
            value={joinDeptId}
            onChange={(e) => setJoinDeptId(e.target.value)}
          >
            <option value="">{t("selectDepartment")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </AppleSelect>
          <AppleSelect
            label={t("position")}
            value={joinPosId}
            onChange={(e) => setJoinPosId(e.target.value)}
          >
            <option value="">{t("selectPosition")}</option>
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </AppleSelect>
        </div>
      </ModalSheet>
    </div>
  );
}

export default function EmployeesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      }
    >
      <EmployeesContent />
    </Suspense>
  );
}
