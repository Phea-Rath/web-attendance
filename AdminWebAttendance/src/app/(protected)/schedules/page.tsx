"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  DAYS_OF_WEEK,
  deleteShiftById,
  fetchDailySchedulesForCompany,
  fetchShiftsForDailies,
  fetchTimeSchedules,
  updateShiftMetadata,
} from "@/lib/firebase/repositories/schedule";
import { fetchAllCompanyBranchMembers } from "@/lib/firebase/repositories/branch";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchDepartments } from "@/lib/firebase/repositories/org";
import type { DailySchedule, Department, Shift, TimeSchedule } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

export default function SchedulesPage() {
  const toast = useToast();
  const { activeCompany, branches } = useCompany();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [dailies, setDailies] = useState<DailySchedule[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSchedule[]>([]);
  const [branchMembers, setBranchMembers] = useState<Record<string, string[]>>({});

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");

  const [editingShift, setEditingShift] = useState<{
    shift: Shift;
    employeeId: string;
    employeeName: string;
    dayName: string;
  } | null>(null);
  const [editBranchId, setEditBranchId] = useState("");
  const [editNote, setEditNote] = useState("");
  const [savingShift, setSavingShift] = useState(false);

  const load = async () => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    setLoading(true);
    try {
      const [emps, dList, slots, depts, bMembers] = await Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchDailySchedulesForCompany(companyId),
        fetchTimeSchedules(),
        fetchDepartments(),
        fetchAllCompanyBranchMembers(companyId),
      ]);
      const sList = await fetchShiftsForDailies(dList.map((d) => d.id));
      setEmployees(emps);
      setDailies(dList);
      setShifts(sList);
      setTimeSlots(slots);
      setDepartments(depts);
      setBranchMembers(bMembers);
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

  const slotMap = useMemo(
    () => Object.fromEntries(timeSlots.map((s) => [s.id, s])),
    [timeSlots],
  );
  const branchMap = useMemo(
    () => Object.fromEntries(branches.map((b) => [b.id, b.name])),
    [branches],
  );
  const deptMap = useMemo(
    () => Object.fromEntries(departments.map((d) => [d.id, d.name])),
    [departments],
  );

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (deptFilter && e.employee.departmentId !== deptFilter) return false;
      if (branchFilter) {
        const empId = e.employee.id;
        const empDailies = dailies.filter((d) => d.employeeInCompanyId === empId);
        const dailyById = Object.fromEntries(empDailies.map((d) => [d.id, d]));
        const empShifts = shifts.filter((s) => s.dailyId && Boolean(dailyById[s.dailyId]));
        if (branchFilter === "__hq__") {
          const hasHqOrUnassigned = empShifts.some(
            (s) => !(s.branchId ?? (s.dailyId ? dailyById[s.dailyId]?.branchId : null)),
          );
          if (!hasHqOrUnassigned) return false;
        } else {
          const isMember = (branchMembers[branchFilter] ?? []).includes(empId);
          const hasBranchShift = empShifts.some(
            (s) => (s.branchId ?? (s.dailyId ? dailyById[s.dailyId]?.branchId : null)) === branchFilter,
          );
          if (!isMember && !hasBranchShift) return false;
        }
      }
      if (q) {
        const name = e.profile?.name?.toLowerCase() ?? "";
        const staffId = e.employee.staffId?.toLowerCase() ?? "";
        if (!name.includes(q) && !staffId.includes(q)) return false;
      }
      return true;
    });
  }, [employees, deptFilter, branchFilter, dailies, shifts, branchMembers, search]);

  const handleDeleteShift = async (shiftId: string) => {
    try {
      await deleteShiftById(shiftId);
      setShifts((prev) => prev.filter((s) => s.id !== shiftId));
      toast.success(t("shiftRemoved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const openEditShift = (shift: Shift, employeeId: string, employeeName: string, dayName: string) => {
    const parentDaily = dailies.find((d) => d.id === shift.dailyId);
    setEditingShift({ shift, employeeId, employeeName, dayName });
    setEditBranchId(shift.branchId ?? parentDaily?.branchId ?? "");
    setEditNote(shift.note ?? "");
  };

  const handleSaveShiftMeta = async () => {
    if (!editingShift) return;
    setSavingShift(true);
    try {
      const dailyId = editingShift.shift.dailyId ?? null;
      const parentDaily = dailyId ? dailies.find((d) => d.id === dailyId) : undefined;
      const legacyDayBranchId = parentDaily?.branchId ?? null;
      await updateShiftMetadata(editingShift.shift.id, {
        branchId: editBranchId || null,
        note: editNote,
        dailyId,
        legacyDayBranchId,
      });
      setShifts((prev) =>
        prev.map((s) => {
          if (s.id === editingShift.shift.id) {
            return { ...s, branchId: editBranchId || null, note: editNote.trim() };
          }
          if (dailyId && legacyDayBranchId && s.dailyId === dailyId && !s.branchId) {
            return { ...s, branchId: legacyDayBranchId };
          }
          return s;
        }),
      );
      if (dailyId && legacyDayBranchId) {
        setDailies((prev) =>
          prev.map((d) => (d.id === dailyId ? { ...d, branchId: null } : d)),
        );
      }
      toast.success(t("shiftUpdated"));
      setEditingShift(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingShift(false);
    }
  };

  const allowedEditBranches = useMemo(() => {
    if (!editingShift) return [];
    return branches.filter(
      (b) => b.isActive && (branchMembers[b.id] ?? []).includes(editingShift.employeeId),
    );
  }, [branches, branchMembers, editingShift]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("schedules")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("schSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/schedules/time-slots">
            <AppleButton variant="secondary" size="sm">
              <Clock className="h-3.5 w-3.5" />
              {t("timeSlotsCount", { count: timeSlots.length })}
            </AppleButton>
          </Link>
          <Link href="/schedules/shifts">
            <AppleButton variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              {t("assignShifts")}
            </AppleButton>
          </Link>
          <AppleButton variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
          </AppleButton>
        </div>
      </div>

      <GlassCard padding="sm" className="grid gap-3 md:grid-cols-12 items-end">
        <div className={branches.length > 0 ? "md:col-span-5" : "md:col-span-7"}>
          <AppleInput
            label={t("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchEmpNameStaff")}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className={branches.length > 0 ? "md:col-span-4" : "md:col-span-5"}>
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
        {branches.length > 0 && (
          <div className="md:col-span-3">
            <AppleSelect
              label={t("branches")}
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
            >
              <option value="">{t("allBranches")}</option>
              <option value="__hq__">{t("companyHqDefault")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </AppleSelect>
          </div>
        )}
      </GlassCard>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : filteredEmployees.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-6 w-6" />}
          title={t("noData")}
          subtitle={t("noEmpForFilter")}
        />
      ) : (
        <div className="space-y-4">
          {filteredEmployees.map((emp) => {
            const empDailies = dailies.filter(
              (d) => d.employeeInCompanyId === emp.employee.id,
            );
            const empName = emp.profile?.name ?? t("employee");
            const deptName = emp.employee.departmentId
              ? deptMap[emp.employee.departmentId]
              : undefined;
            return (
              <GlassCard key={emp.employee.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href={`/employees/${emp.employee.id}`}
                    className="group flex min-w-0 items-center gap-3"
                  >
                    <ProfileAvatar
                      src={emp.profile?.profileUrl}
                      name={empName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[#007aff] dark:group-hover:text-[#0a84ff]">
                        {empName}
                      </h3>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {emp.employee.staffId ? `#${emp.employee.staffId} · ` : ""}
                        {deptName ? `${deptName} · ` : ""}
                        {t("scheduledDaysCount", { count: empDailies.length })}
                      </p>
                    </div>
                  </Link>
                  <Link href={`/schedules/shifts?emp=${emp.employee.id}`}>
                    <AppleButton variant="secondary" size="sm">
                      {t("editWeeklyPlan")}
                    </AppleButton>
                  </Link>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
                  {DAYS_OF_WEEK.map((day) => {
                    const daily = empDailies.find(
                      (d) => d.dayName?.toLowerCase() === day.toLowerCase(),
                    );
                    const dayShifts = daily
                      ? [...shifts.filter((s) => s.dailyId === daily.id)].sort((a, b) => {
                          const sa = a.timeId ? slotMap[a.timeId]?.startTime ?? "" : "";
                          const sb = b.timeId ? slotMap[b.timeId]?.startTime ?? "" : "";
                          return sa.localeCompare(sb);
                        })
                      : [];
                    return (
                      <div
                        key={day}
                        className="rounded-xl border apple-hairline bg-[var(--bg-subtle)] p-2.5 text-[11px]"
                      >
                        <p className="font-bold text-[var(--text-primary)] mb-1">
                          {t(`wd${day.slice(0, 3)}`)}
                        </p>
                        {dayShifts.length === 0 ? (
                          <span className="text-[var(--text-secondary)]/60">{t("dayOff")}</span>
                        ) : (
                          <div className="space-y-1.5">
                            {dayShifts.map((s) => {
                              const slot = s.timeId ? slotMap[s.timeId] : undefined;
                              const effectiveBranchId = s.branchId ?? daily?.branchId;
                              const bName = effectiveBranchId ? branchMap[effectiveBranchId] : undefined;
                              return (
                                <div
                                  key={s.id}
                                  className="rounded-lg bg-[var(--bg-elevated)] p-1.5 border apple-hairline space-y-0.5"
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <span className="font-semibold tabular-nums">
                                      {slot
                                        ? `${slot.startTime} - ${slot.endTime}`
                                        : t("shift")}
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openEditShift(s, emp.employee.id, empName, day)
                                        }
                                        className="text-[var(--text-secondary)] hover:text-[#007aff] cursor-pointer"
                                        title={t("editShiftBranchNote")}
                                      >
                                        <Edit3 className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteShift(s.id)}
                                        className="text-[var(--text-secondary)] hover:text-[#ff3b30] cursor-pointer"
                                        title={t("deleteShift")}
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                  {bName && <StatusBadge label={bName} tone="gold" />}
                                  {s.note && (
                                    <p className="text-[10px] text-[var(--text-secondary)] truncate">
                                      {s.note}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={Boolean(editingShift)}
        onClose={() => setEditingShift(null)}
        title={t("editShiftDetails")}
        subtitle={
          editingShift
            ? `${editingShift.employeeName} · ${t(`day${editingShift.dayName}`)}`
            : ""
        }
        footer={
          <>
            <AppleButton variant="secondary" onClick={() => setEditingShift(null)}>
              {t("cancel")}
            </AppleButton>
            <AppleButton loading={savingShift} onClick={handleSaveShiftMeta}>
              {t("save")}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          <AppleSelect
            label={t("branches")}
            value={editBranchId}
            onChange={(e) => setEditBranchId(e.target.value)}
          >
            <option value="">{t("companyHqDefault")}</option>
            {allowedEditBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </AppleSelect>
          {allowedEditBranches.length === 0 && branches.length > 0 && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              {t("addToBranchFirst")}
            </p>
          )}
          <AppleInput
            label={t("shiftNote")}
            value={editNote}
            onChange={(e) => setEditNote(e.target.value)}
            placeholder={t("optionalShiftNote")}
          />
        </div>
      </ModalSheet>
    </div>
  );
}
