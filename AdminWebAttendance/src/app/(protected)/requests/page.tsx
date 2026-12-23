"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, FileText, RefreshCw, Search, UserPlus, X } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import {
  fetchLeaveDetailsForRequests,
  fetchRequestsForEmployees,
  fetchTimeRangeDetailsForRequests,
  formatRequestTypeLabel,
  normalizeRequestType,
  parseRequestTypeParam,
} from "@/lib/firebase/repositories/request";
import {
  approveJoinRequest,
  fetchJoinRequests,
  markJoinRequestSeen,
  rejectJoinRequest,
} from "@/lib/firebase/repositories/join";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";
import { fetchDepartments, fetchPositions } from "@/lib/firebase/repositories/org";
import { formatDateDisplay, formatDateTimeDisplay } from "@/lib/utils/time";
import type {
  Department,
  JoinRequest,
  LeaveDetail,
  Position,
  Profile,
  RequestItem,
  TimeRangeDetail,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

function RequestsContent() {
  const searchParams = useSearchParams();
  const toast = useToast();
  const { activeCompany, userLimit, branches } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [leaveDetails, setLeaveDetails] = useState<LeaveDetail[]>([]);
  const [timeRanges, setTimeRanges] = useState<TimeRangeDetail[]>([]);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [joins, setJoins] = useState<JoinRequest[]>([]);
  const [joinProfiles, setJoinProfiles] = useState<Record<string, Profile>>({});
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);

  const [tab, setTab] = useState<"pending" | "approved" | "rejected" | "joins" | "all">("pending");
  const [typeFilter, setTypeFilter] = useState<string>(() =>
    parseRequestTypeParam(searchParams.get("type")),
  );
  const [search, setSearch] = useState("");

  const [approvingJoin, setApprovingJoin] = useState<JoinRequest | null>(null);
  const [joinDeptId, setJoinDeptId] = useState("");
  const [joinPosId, setJoinPosId] = useState("");
  const [joinStaffId, setJoinStaffId] = useState("");
  const [busyJoin, setBusyJoin] = useState(false);

  const load = async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      const [emps, joinList, depts, poss] = await Promise.all([
        fetchEmployeesWithProfiles(activeCompany.id),
        fetchJoinRequests(activeCompany.id),
        fetchDepartments(),
        fetchPositions(),
      ]);
      const reqs = await fetchRequestsForEmployees(emps.map((e) => e.employee.id));
      const reqIds = reqs.map((r) => r.id);
      const [lDetails, tRanges, jProfiles] = await Promise.all([
        fetchLeaveDetailsForRequests(reqIds),
        fetchTimeRangeDetailsForRequests(reqIds),
        fetchProfilesByUserIds(joinList.map((j) => j.userId ?? "").filter(Boolean)),
      ]);
      setEmployees(emps);
      setRequests(reqs);
      setLeaveDetails(lDetails);
      setTimeRanges(tRanges);
      setJoins(joinList);
      setJoinProfiles(jProfiles);
      setDepartments(depts);
      setPositions(poss);
    } catch (err) {
      console.error("Failed to load requests:", err);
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

  const empMap = useMemo(
    () => Object.fromEntries(employees.map((e) => [e.employee.id, e])),
    [employees],
  );

  const leavesByReq = useMemo(() => {
    const map: Record<string, LeaveDetail[]> = {};
    leaveDetails.forEach((ld) => {
      if (!ld.requestId) return;
      (map[ld.requestId] ??= []).push(ld);
    });
    return map;
  }, [leaveDetails]);

  const rangesByReq = useMemo(() => {
    const map: Record<string, TimeRangeDetail[]> = {};
    timeRanges.forEach((tr) => {
      if (!tr.requestId) return;
      (map[tr.requestId] ??= []).push(tr);
    });
    return map;
  }, [timeRanges]);

  const counts = useMemo(
    () => ({
      pending: requests.filter((r) => r.status === "pending").length,
      approved: requests.filter((r) => r.status === "approved").length,
      rejected: requests.filter((r) => r.status === "rejected").length,
      joins: joins.filter((j) => j.status === "pending").length,
      all: requests.length,
    }),
    [requests, joins],
  );

  const filtered = useMemo(() => {
    if (tab === "joins") return [];
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (tab !== "all" && r.status !== tab) return false;
      if (typeFilter && normalizeRequestType(r.type) !== typeFilter) {
        return false;
      }
      if (q) {
        const emp = r.employeeInCompanyId ? empMap[r.employeeInCompanyId] : undefined;
        const name = emp?.profile?.name?.toLowerCase() ?? "";
        const staffId = emp?.employee.staffId?.toLowerCase() ?? "";
        const reason = r.employeeReason?.toLowerCase() ?? "";
        if (!name.includes(q) && !staffId.includes(q) && !reason.includes(q)) return false;
      }
      return true;
    });
  }, [requests, tab, typeFilter, search, empMap]);

  const filteredJoins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return joins.filter((j) => {
      if (!q) return true;
      const p = j.userId ? joinProfiles[j.userId] : undefined;
      return (
        (p?.name ?? "").toLowerCase().includes(q) ||
        (p?.phone ?? "").toLowerCase().includes(q) ||
        (j.reason ?? "").toLowerCase().includes(q)
      );
    });
  }, [joins, joinProfiles, search]);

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("requests")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("reqSubtitle")}
          </p>
        </div>
        <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          {t("refresh")}
        </AppleButton>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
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
            { value: "pending", label: t("pending"), count: counts.pending },
            { value: "approved", label: t("approved"), count: counts.approved },
            { value: "rejected", label: t("rejected"), count: counts.rejected },
            { value: "joins", label: t("join"), count: counts.joins },
            { value: "all", label: t("all"), count: counts.all },
          ]}
        />
      </div>

      <GlassCard padding="sm" className="grid gap-3 md:grid-cols-12 items-end">
        <div className={tab === "joins" ? "md:col-span-12" : "md:col-span-8"}>
          <AppleInput
            label={t("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === "joins"
                ? t("reqSearchJoin")
                : t("reqSearch")
            }
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        {tab !== "joins" && (
          <div className="md:col-span-4">
            <AppleSelect
              label={t("type")}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">{t("allTypes")}</option>
              <option value="leave">{t("leave")}</option>
              <option value="over_time">{t("overtime")}</option>
              <option value="out_of_office">{t("outOfOfficeShort")}</option>
            </AppleSelect>
          </div>
        )}
      </GlassCard>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : tab === "joins" ? (
        filteredJoins.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="h-6 w-6" />}
            title={t("reqNoJoins")}
            subtitle={t("reqNoJoinsSub")}
          />
        ) : (
          <div className="space-y-3">
            {filteredJoins.map((j) => {
              const p = j.userId ? joinProfiles[j.userId] : undefined;
              const isPendingJoin = j.status === "pending";
              const name = p?.name ?? j.userId ?? t("applicant");
              return (
                <GlassCard
                  key={j.id}
                  className="flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProfileAvatar src={p?.profileUrl} name={name} size="md" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {name}
                        </h3>
                        <StatusBadge label={j.status} />
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {p?.phone ?? p?.email ?? ""} · {t("requestedOn")}{" "}
                        {formatDateTimeDisplay(j.createdAt, lang)}
                      </p>
                      {j.branchId && (
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {t("branch")}:{" "}
                          {branches.find((b) => b.id === j.branchId)?.name ??
                            j.branchName ??
                            j.branchId}
                        </p>
                      )}
                      {j.reason && (
                        <p className="text-xs text-[var(--text-primary)]/90">{j.reason}</p>
                      )}
                    </div>
                  </div>
                  {isPendingJoin && (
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
        )
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title={t("noData")}
          subtitle={t("reqNoMatch")}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((req) => {
            const emp = req.employeeInCompanyId
              ? empMap[req.employeeInCompanyId]
              : undefined;
            const empName = emp?.profile?.name ?? t("employee");
            const leaves = leavesByReq[req.id] ?? [];
            const ranges = rangesByReq[req.id] ?? [];
            const detailSummary =
              leaves.length > 0
                ? `${leaves.length} leave day(s): ${leaves
                    .slice(0, 2)
                    .map((l) => l.leaveType ?? l.dayName)
                    .filter(Boolean)
                    .join(", ")}`
                : ranges.length > 0
                  ? `${ranges[0].startTime ?? ""} – ${ranges[0].endTime ?? ""}${ranges.length > 1 ? ` (+${ranges.length - 1})` : ""}`
                  : null;
            return (
              <Link key={req.id} href={`/requests/${req.id}`}>
                <GlassCard interactive className="h-full space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProfileAvatar
                        src={emp?.profile?.profileUrl}
                        name={empName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {!req.seen && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--link)]" />
                          )}
                          <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                            {empName}
                          </h3>
                          {emp?.employee.staffId && (
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              #{emp.employee.staffId}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          {formatDateDisplay(req.startDate, lang)} →{" "}
                          {formatDateDisplay(req.endDate ?? req.startDate, lang)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {req.type && (
                        <StatusBadge
                          label={formatRequestTypeLabel(req.type)}
                          tone="blue"
                        />
                      )}
                      <StatusBadge label={req.status} />
                    </div>
                  </div>
                  <p className="line-clamp-2 text-xs text-[var(--text-primary)]/90">
                    {req.employeeReason || t("noReasonSpecified")}
                  </p>
                  {detailSummary && (
                    <p className="text-[11px] font-medium text-[var(--link)] dark:text-[var(--link-dark)] tabular-nums">
                      {detailSummary}
                    </p>
                  )}
                  {req.adminReason && (
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {t("adminNoteValue", { note: req.adminReason })}
                    </p>
                  )}
                </GlassCard>
              </Link>
            );
          })}
        </div>
      )}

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

export default function RequestsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <ChomnenhLoader />
        </div>
      }
    >
      <RequestsContent />
    </Suspense>
  );
}
