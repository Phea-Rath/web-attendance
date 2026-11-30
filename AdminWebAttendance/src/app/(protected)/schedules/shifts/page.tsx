"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Copy,
  Eraser,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  DAYS_OF_WEEK,
  assignEmployeeWeeklySchedules,
  fetchDailySchedulesForCompany,
  fetchShiftsForDailies,
  fetchTimeSchedules,
  type DayShiftSelection,
} from "@/lib/firebase/repositories/schedule";
import { fetchAllCompanyBranchMembers } from "@/lib/firebase/repositories/branch";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchDepartments } from "@/lib/firebase/repositories/org";
import { doTimeSlotsOverlap } from "@/lib/utils/time";
import type {
  DailySchedule,
  Department,
  Shift,
  TimeSchedule,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

function AssignShiftsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { activeCompany, branches } = useCompany();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSchedule[]>([]);
  const [dailies, setDailies] = useState<DailySchedule[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [branchMembers, setBranchMembers] = useState<Record<string, string[]>>({});

  const [selectedEmpIds, setSelectedEmpIds] = useState<Set<string>>(new Set());
  const [empSearch, setEmpSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [defaultBranchId, setDefaultBranchId] = useState("");
  const [copyTemplateModalOpen, setCopyTemplateModalOpen] = useState(false);

  const [daysState, setDaysState] = useState<Record<string, DayShiftSelection["slots"]>>(() =>
    Object.fromEntries(DAYS_OF_WEEK.map((d) => [d, []])),
  );

  const buildScheduleStateForEmp = (
    empId: string,
    dList: DailySchedule[],
    sList: Shift[],
  ): Record<string, DayShiftSelection["slots"]> => {
    const state: Record<string, DayShiftSelection["slots"]> = {};
    DAYS_OF_WEEK.forEach((d) => {
      const daily = dList.find(
        (item) =>
          item.employeeInCompanyId === empId &&
          item.dayName?.toLowerCase() === d.toLowerCase(),
      );
      if (!daily) {
        state[d] = [];
        return;
      }
      const dayBranch = daily.branchId ?? null;
      state[d] = sList
        .filter((s) => s.dailyId === daily.id && s.timeId)
        .map((s) => ({
          timeId: s.timeId ?? "",
          branchId: s.branchId ?? dayBranch,
          note: s.note ?? "",
        }));
    });
    return state;
  };

  useEffect(() => {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    queueMicrotask(() => {
      setLoading(true);
      Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchTimeSchedules(),
        fetchDepartments(),
        fetchDailySchedulesForCompany(companyId),
        fetchAllCompanyBranchMembers(companyId),
      ])
        .then(async ([emps, slots, depts, dList, bMembers]) => {
          const sList = await fetchShiftsForDailies(dList.map((d) => d.id));
          setEmployees(emps);
          setTimeSlots(slots);
          setDepartments(depts);
          setDailies(dList);
          setShifts(sList);
          setBranchMembers(bMembers);

          const pre = searchParams.get("emp");
          if (pre) {
            setSelectedEmpIds(new Set([pre]));
            const hasExisting = dList.some((d) => d.employeeInCompanyId === pre);
            if (hasExisting) {
              const existingState = buildScheduleStateForEmp(pre, dList, sList);
              setDaysState(existingState);
              const distinctBranches = Array.from(
                new Set(
                  Object.values(existingState)
                    .flat()
                    .map((slot) => slot.branchId ?? "")
                    .filter(Boolean),
                ),
              );
              setDefaultBranchId(distinctBranches.length === 1 ? distinctBranches[0] : "");
              return;
            }
          }

          if (slots.length > 0) {
            const monFri = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
            const initial: Record<string, DayShiftSelection["slots"]> = {};
            DAYS_OF_WEEK.forEach((d) => {
              initial[d] = monFri.includes(d) ? [{ timeId: slots[0].id }] : [];
            });
            setDaysState(initial);
          }
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [activeCompany?.id, searchParams]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (deptFilter && e.employee.departmentId !== deptFilter) return false;
      if (q) {
        const name = e.profile?.name?.toLowerCase() ?? "";
        const staffId = e.employee.staffId?.toLowerCase() ?? "";
        if (!name.includes(q) && !staffId.includes(q)) return false;
      }
      return true;
    });
  }, [employees, empSearch, deptFilter]);

  const allowedBranches = useMemo(() => {
    const activeBranches = branches.filter((b) => b.isActive);
    if (selectedEmpIds.size === 0) return activeBranches;
    const selectedArr = Array.from(selectedEmpIds);
    return activeBranches.filter((b) => {
      const members = branchMembers[b.id] ?? [];
      return selectedArr.every((empId) => members.includes(empId));
    });
  }, [branches, branchMembers, selectedEmpIds]);

  const allowedBranchIdSet = useMemo(
    () => new Set(allowedBranches.map((b) => b.id)),
    [allowedBranches],
  );

  const employeesWithSchedules = useMemo(() => {
    const empIdsWithDaily = new Set(
      dailies.map((d) => d.employeeInCompanyId).filter((id): id is string => Boolean(id)),
    );
    return employees.filter((e) => empIdsWithDaily.has(e.employee.id));
  }, [employees, dailies]);

  const toggleEmp = (id: string) => {
    setSelectedEmpIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addSlotToDay = (day: string) => {
    if (timeSlots.length === 0) {
      toast.warning(t("createTimeSlotFirst"));
      return;
    }
    const validBranch =
      defaultBranchId && allowedBranchIdSet.has(defaultBranchId) ? defaultBranchId : null;
    setDaysState((prev) => ({
      ...prev,
      [day]: [...prev[day], { timeId: timeSlots[0].id, branchId: validBranch }],
    }));
  };

  const removeSlotFromDay = (day: string, index: number) => {
    setDaysState((prev) => ({
      ...prev,
      [day]: prev[day].filter((_, i) => i !== index),
    }));
  };

  const copyMondayToWeekdays = () => {
    const mon = daysState.Monday ?? [];
    setDaysState((prev) => ({
      ...prev,
      Tuesday: mon.map((s) => ({ ...s })),
      Wednesday: mon.map((s) => ({ ...s })),
      Thursday: mon.map((s) => ({ ...s })),
      Friday: mon.map((s) => ({ ...s })),
    }));
    toast.info(t("copiedMonFri"));
  };

  const clearAllDays = () => {
    setDaysState(Object.fromEntries(DAYS_OF_WEEK.map((d) => [d, []])));
    toast.info(t("clearedDayOff"));
  };

  const applyTemplateFromEmployee = (templateEmpId: string) => {
    const state = buildScheduleStateForEmp(templateEmpId, dailies, shifts);
    const sanitized: Record<string, DayShiftSelection["slots"]> = {};
    DAYS_OF_WEEK.forEach((d) => {
      sanitized[d] = (state[d] ?? []).map((slot) => ({
        ...slot,
        branchId: slot.branchId && allowedBranchIdSet.has(slot.branchId) ? slot.branchId : null,
      }));
    });
    setDaysState(sanitized);
    setDefaultBranchId("");
    setCopyTemplateModalOpen(false);
    const sourceEmp = employees.find((e) => e.employee.id === templateEmpId);
    toast.success(t("loadedTemplateFrom", { name: sourceEmp?.profile?.name ?? t("employee") }));
  };

  const handleSave = async () => {
    if (!activeCompany?.id) return;
    if (selectedEmpIds.size === 0) {
      toast.warning(t("selectOneEmployee"));
      return;
    }

    const slotMap = Object.fromEntries(timeSlots.map((ts) => [ts.id, ts]));
    for (const day of DAYS_OF_WEEK) {
      const list = daysState[day] ?? [];
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const a = slotMap[list[i].timeId];
          const b = slotMap[list[j].timeId];
          if (a && b && doTimeSlotsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
            toast.warning(
              t("slotOverlap", { day: t(`day${day}`), a: `${a.startTime}–${a.endTime}`, b: `${b.startTime}–${b.endTime}` }),
            );
            return;
          }
        }
        const bId = list[i].branchId;
        if (bId && !allowedBranchIdSet.has(bId)) {
          toast.warning(
            t("branchNotForAll", { day: t(`day${day}`) }),
          );
          return;
        }
      }
    }

    const validDefaultBranch =
      defaultBranchId && allowedBranchIdSet.has(defaultBranchId) ? defaultBranchId : null;

    setSaving(true);
    try {
      const selectedList = employees
        .filter((e) => selectedEmpIds.has(e.employee.id))
        .map((e) => ({ id: e.employee.id, userId: e.employee.userId }));
      const daySelections: DayShiftSelection[] = DAYS_OF_WEEK.map((d) => ({
        dayName: d,
        slots: (daysState[d] ?? []).map((slot) => ({
          ...slot,
          branchId:
            slot.branchId && allowedBranchIdSet.has(slot.branchId)
              ? slot.branchId
              : null,
        })),
      }));
      await assignEmployeeWeeklySchedules({
        companyId: activeCompany.id,
        employees: selectedList,
        days: daySelections,
        timeSchedules: timeSlots,
        defaultBranchId: validDefaultBranch,
      });
      toast.success(t("scheduleAssigned", { count: selectedList.length }));
      router.push("/schedules");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/schedules"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("backToPage", { page: t("schedules") })}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("assignWeeklyShifts")}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {employeesWithSchedules.length > 0 && (
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() => setCopyTemplateModalOpen(true)}
            >
              <Users className="h-3.5 w-3.5" />
              {t("copyFromEmployee")}
            </AppleButton>
          )}
          <AppleButton variant="secondary" size="sm" onClick={copyMondayToWeekdays}>
            <Copy className="h-3.5 w-3.5" />
            {t("copyMonFri")}
          </AppleButton>
          <AppleButton variant="secondary" size="sm" onClick={clearAllDays}>
            <Eraser className="h-3.5 w-3.5" />
            {t("clearDays")}
          </AppleButton>
          <AppleButton onClick={handleSave} loading={saving}>
            <Save className="h-4 w-4" />
            {t("saveWeeklySchedule")}
          </AppleButton>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Employees Picker */}
        <GlassCard className="lg:col-span-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t("selectEmployeesCount", { count: selectedEmpIds.size })}
            </h2>
            <button
              type="button"
              onClick={() => {
                if (selectedEmpIds.size === filteredEmployees.length && filteredEmployees.length > 0) {
                  setSelectedEmpIds(new Set());
                } else {
                  setSelectedEmpIds(new Set(filteredEmployees.map((e) => e.employee.id)));
                }
              }}
              className="text-xs font-semibold text-[#007aff] cursor-pointer"
            >
              {selectedEmpIds.size === filteredEmployees.length && filteredEmployees.length > 0
                ? t("clear")
                : t("selectVisible")}
            </button>
          </div>

          <AppleInput
            value={empSearch}
            onChange={(e) => setEmpSearch(e.target.value)}
            placeholder={t("searchEmployee")}
            leftIcon={<Search className="h-3.5 w-3.5" />}
          />

          <AppleSelect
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

          <AppleSelect
            label={t("defaultBranchTag")}
            value={allowedBranchIdSet.has(defaultBranchId) ? defaultBranchId : ""}
            onChange={(e) => setDefaultBranchId(e.target.value)}
          >
            <option value="">{t("companyHqDefault")}</option>
            {allowedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </AppleSelect>

          {branches.length > 0 && allowedBranches.length < branches.length && selectedEmpIds.size > 0 && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              {t("branchesAllMembersOnly")}
            </p>
          )}

          <div className="max-h-96 overflow-y-auto space-y-1.5 pr-1">
            {filteredEmployees.map((emp) => {
              const checked = selectedEmpIds.has(emp.employee.id);
              const empName = emp.profile?.name ?? t("employee");
              return (
                <label
                  key={emp.employee.id}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 text-xs cursor-pointer transition-colors ${
                    checked
                      ? "border-[#1A2B4C] bg-[#1A2B4C]/8 dark:border-[#0a84ff] dark:bg-[#0a84ff]/15"
                      : "apple-hairline hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleEmp(emp.employee.id)}
                    className="h-4 w-4 shrink-0 accent-[#1A2B4C]"
                  />
                  <ProfileAvatar
                    src={emp.profile?.profileUrl}
                    name={empName}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[var(--text-primary)]">
                      {empName}
                    </p>
                    {emp.employee.staffId && (
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        #{emp.employee.staffId}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        </GlassCard>

        {/* Right: 7-Day Schedule Grid */}
        <div className="lg:col-span-8 space-y-3">
          {DAYS_OF_WEEK.map((day) => {
            const list = daysState[day] ?? [];
            return (
              <GlassCard key={day} padding="sm" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {t(`day${day}`)}
                  </h3>
                  <AppleButton
                    size="sm"
                    variant="secondary"
                    onClick={() => addSlotToDay(day)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("addShift")}
                  </AppleButton>
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">{t("dayOff")}</p>
                ) : (
                  <div className="space-y-2">
                    {list.map((slotItem, idx) => (
                      <div
                        key={idx}
                        className="grid gap-2 sm:grid-cols-12 items-center rounded-xl bg-[var(--bg-subtle)] p-2.5"
                      >
                        <div className="sm:col-span-5">
                          <select
                            value={slotItem.timeId}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...slotItem, timeId: e.target.value };
                              setDaysState((p) => ({ ...p, [day]: next }));
                            }}
                            className="h-9 w-full rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-2.5 text-xs"
                          >
                            {timeSlots.map((ts) => (
                              <option key={ts.id} value={ts.id}>
                                {ts.startTime} - {ts.endTime}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <select
                            value={
                              slotItem.branchId && allowedBranchIdSet.has(slotItem.branchId)
                                ? slotItem.branchId
                                : ""
                            }
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = {
                                ...slotItem,
                                branchId: e.target.value || null,
                              };
                              setDaysState((p) => ({ ...p, [day]: next }));
                            }}
                            className="h-9 w-full rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-2.5 text-xs"
                          >
                            <option value="">{t("defaultBranch")}</option>
                            {allowedBranches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <AppleInput
                            value={slotItem.note ?? ""}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...slotItem, note: e.target.value };
                              setDaysState((p) => ({ ...p, [day]: next }));
                            }}
                            placeholder={t("noteOptional")}
                            className="h-5 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => removeSlotFromDay(day, idx)}
                            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#ff3b30] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      </div>

      <ModalSheet
        open={copyTemplateModalOpen}
        onClose={() => setCopyTemplateModalOpen(false)}
        title={t("copyScheduleTitle")}
        subtitle={t("copyScheduleSub")}
      >
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {employeesWithSchedules.map((emp) => {
            const empName = emp.profile?.name ?? t("employee");
            const dayCount = dailies.filter((d) => d.employeeInCompanyId === emp.employee.id).length;
            return (
              <button
                key={emp.employee.id}
                type="button"
                onClick={() => applyTemplateFromEmployee(emp.employee.id)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ProfileAvatar src={emp.profile?.profileUrl} name={empName} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {empName}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {emp.employee.staffId ? `#${emp.employee.staffId} · ` : ""}
                      {t("scheduledDaysCountShort", { count: dayCount })}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#007aff]">{t("useTemplate")}</span>
              </button>
            );
          })}
        </div>
      </ModalSheet>
    </div>
  );
}

export default function AssignShiftsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      }
    >
      <AssignShiftsContent />
    </Suspense>
  );
}
