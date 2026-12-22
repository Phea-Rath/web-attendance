"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calendar, Plus, Save, Search, Trash2 } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import { saveGroupCF } from "@/lib/firebase/repositories/group";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchDepartments, fetchPositions } from "@/lib/firebase/repositories/org";
import { DAYS_OF_WEEK } from "@/lib/firebase/repositories/schedule";
import { enumerateDates } from "@/lib/domain/reports";
import { ApiRejectedError } from "@/lib/api/client";
import { from24HourInput, to24HourInput, toYmd } from "@/lib/utils/time";
import type {
  Department,
  Group,
  GroupDetail,
  GroupOnlyDay,
  GroupStatus,
  GroupType,
  Position,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput, AppleSelect, AppleTextarea } from "@/components/ui/AppleInput";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

const JS_WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function GroupForm({
  mode,
  initialGroup,
  initialDetails = [],
  initialOnlyDays = [],
}: {
  mode: "create" | "edit";
  initialGroup?: Group | null;
  initialDetails?: GroupDetail[];
  initialOnlyDays?: GroupOnlyDay[];
}) {
  const router = useRouter();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loadingEmps, setLoadingEmps] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState(initialGroup?.name ?? "");
  const [description, setDescription] = useState(initialGroup?.description ?? "");
  const [address, setAddress] = useState(initialGroup?.address ?? "");
  const [type, setType] = useState<GroupType>(initialGroup?.type ?? "overTime");
  const [status, setStatus] = useState<GroupStatus>(initialGroup?.status ?? "active");
  const [startDate, setStartDate] = useState(
    initialGroup?.startDate ? toYmd(initialGroup.startDate) : toYmd(new Date()),
  );
  const [endDate, setEndDate] = useState(
    initialGroup?.endDate ? toYmd(initialGroup.endDate) : toYmd(new Date()),
  );
  const [isPublish, setIsPublish] = useState(initialGroup?.isPublish ?? false);
  const [publishExpired, setPublishExpired] = useState(
    initialGroup?.publishExpired ? toYmd(initialGroup.publishExpired) : "",
  );

  const [empSearch, setEmpSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [posFilter, setPosFilter] = useState("");

  const [selectedUsers, setSelectedUsers] = useState<
    Record<
      string,
      {
        isAllowReject: boolean;
        initialAllowReject?: boolean;
        status: "pending" | "approved" | "rejected";
      }
    >
  >(() => {
    const map: Record<
      string,
      {
        isAllowReject: boolean;
        initialAllowReject?: boolean;
        status: "pending" | "approved" | "rejected";
      }
    > = {};
    initialDetails.forEach((d) => {
      if (d.employeeInCompanyId) {
        map[d.employeeInCompanyId] = {
          isAllowReject: d.isAllowReject,
          initialAllowReject: d.isAllowReject,
          status: d.status,
        };
      }
    });
    return map;
  });

  const [days, setDays] = useState<
    Array<{ dayName: string; start24: string; end24: string }>
  >(() =>
    initialOnlyDays.length > 0
      ? initialOnlyDays.map((d) => ({
          dayName: d.dayName ?? "Monday",
          start24: to24HourInput(d.startTime) || "17:30",
          end24: to24HourInput(d.endTime) || "20:00",
        }))
      : [],
  );

  useEffect(() => {
    if (!activeCompany?.id) return;
    const companyId = activeCompany.id;
    queueMicrotask(() => {
      setLoadingEmps(true);
      Promise.all([
        fetchEmployeesWithProfiles(companyId),
        fetchDepartments(),
        fetchPositions(),
      ])
        .then(([emps, depts, poss]) => {
          setEmployees(emps);
          setDepartments(depts);
          setPositions(poss);
        })
        .catch(console.error)
        .finally(() => setLoadingEmps(false));
    });
  }, [activeCompany?.id]);

  // Valid weekdays between startDate and endDate
  const allowedWeekdays = useMemo(() => {
    if (!startDate || !endDate) return [...DAYS_OF_WEEK];
    const s = new Date(`${startDate}T00:00:00`);
    const e = new Date(`${endDate}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) {
      return [...DAYS_OF_WEEK];
    }
    const set = new Set<string>();
    enumerateDates(s, e).forEach((d) => {
      set.add(JS_WEEKDAYS[d.getDay()]);
    });
    return DAYS_OF_WEEK.filter((w) => set.has(w));
  }, [startDate, endDate]);

  const handleDateRangeChange = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    if (!nextStart || !nextEnd) return;
    const s = new Date(`${nextStart}T00:00:00`);
    const e = new Date(`${nextEnd}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return;
    const validSet = new Set(
      enumerateDates(s, e).map((d) => JS_WEEKDAYS[d.getDay()]),
    );
    setDays((prev) => prev.filter((d) => validSet.has(d.dayName)));
  };

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (deptFilter && e.employee.departmentId !== deptFilter) return false;
      if (posFilter && e.employee.positionId !== posFilter) return false;
      if (q) {
        const empName = e.profile?.name?.toLowerCase() ?? "";
        const staffId = e.employee.staffId?.toLowerCase() ?? "";
        if (!empName.includes(q) && !staffId.includes(q)) return false;
      }
      return true;
    });
  }, [employees, deptFilter, posFilter, empSearch]);

  const toggleMember = (eicId: string) => {
    setSelectedUsers((prev) => {
      const next = { ...prev };
      if (next[eicId]) {
        delete next[eicId];
      } else {
        next[eicId] = { isAllowReject: false, status: "approved" };
      }
      return next;
    });
  };

  const selectedEntries = Object.values(selectedUsers);
  const allSelectedAllowReject =
    selectedEntries.length > 0 && selectedEntries.every((v) => v.isAllowReject);

  const toggleAllowRejectAll = (allow: boolean) => {
    setSelectedUsers((prev) => {
      const next: typeof prev = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = {
          ...v,
          isAllowReject: allow,
          status: allow
            ? v.initialAllowReject
              ? v.status
              : "pending"
            : "approved",
        };
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany?.id) return;
    if (!name.trim()) {
      toast.warning(t("grpNameRequired"));
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      toast.warning(t("endBeforeStartCap"));
      return;
    }

    const prunedDays = days.filter((d) =>
      allowedWeekdays.includes(d.dayName as (typeof DAYS_OF_WEEK)[number]),
    );

    const memberPayload = Object.entries(selectedUsers)
      .map(([eicId, cfg]) => {
        const emp = employees.find((x) => x.employee.id === eicId);
        let computedStatus: "pending" | "approved" | "rejected" = cfg.status;
        if (cfg.isAllowReject) {
          if (mode === "create" || cfg.initialAllowReject === false || cfg.status === "approved") {
            // Preserve previously accepted response only if isAllowReject was already enabled
            computedStatus = cfg.initialAllowReject ? cfg.status : "pending";
          }
        } else {
          computedStatus = "approved";
        }
        return {
          employeeInCompanyId: eicId,
          userId: emp?.employee.userId ?? "",
          isAllowReject: cfg.isAllowReject,
          status: computedStatus,
        };
      })
      .filter((x) => x.userId);

    setSaving(true);
    try {
      const res = await saveGroupCF({
        id: initialGroup?.id,
        companyId: activeCompany.id,
        name,
        description,
        address,
        type,
        status,
        isPublish,
        action: mode === "edit" ? "update" : "create",
        notificationTitle: name,
        startDate: startDate ? new Date(`${startDate}T00:00:00`) : null,
        endDate: endDate ? new Date(`${endDate}T23:59:59`) : null,
        publishExpired:
          isPublish && publishExpired
            ? new Date(`${publishExpired}T23:59:59`)
            : null,
        selectedUsers: memberPayload,
        selectedDays: prunedDays.map((d) => ({
          dayName: d.dayName,
          startTime: from24HourInput(d.start24),
          endTime: from24HourInput(d.end24),
        })),
        lang,
      });
      toast.success(
        mode === "edit"
          ? t("grpUpdated")
          : isPublish
            ? t("grpCreatedPublished")
            : t("grpSavedDraft"),
      );
      const targetId = initialGroup?.id ?? res.groupId ?? res.id;
      router.push(targetId ? `/groups/${targetId}` : "/groups");
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={initialGroup ? `/groups/${initialGroup.id}` : "/groups"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("backToPage", { page: t("groups") })}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {mode === "edit" ? t("editNamed", { name: initialGroup?.name ?? t("group") }) : t("createNewGroup")}
          </h1>
        </div>
        <AppleButton type="submit" loading={saving}>
          <Save className="h-4 w-4" />
          {mode === "edit" ? t("updateGroup") : t("saveGroup")}
        </AppleButton>
      </div>

      <GlassCard className="grid gap-4 sm:grid-cols-2">
        <AppleInput
          label={t("groupName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("egGroupName")}
        />
        <AppleSelect
          label={t("groupType")}
          value={type}
          onChange={(e) => setType(e.target.value as GroupType)}
        >
          <option value="overTime">{t("overtime")}</option>
          <option value="outOfOffice">{t("outOfOfficeShort")}</option>
          <option value="meeting">{t("meetingEvent")}</option>
        </AppleSelect>

        <AppleSelect
          label={t("status")}
          value={status}
          onChange={(e) => setStatus(e.target.value as GroupStatus)}
        >
          <option value="active">{t("statusActive")}</option>
          <option value="inactive">{t("statusInactive")}</option>
          <option value="expired">{t("statusExpired")}</option>
        </AppleSelect>

        <AppleInput
          label={t("locationAddress")}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder={t("egLocation")}
        />

        <AppleInput
          label={t("startDate")}
          type="date"
          value={startDate}
          onChange={(e) => handleDateRangeChange(e.target.value, endDate)}
        />
        <AppleInput
          label={t("endDate")}
          type="date"
          value={endDate}
          onChange={(e) => handleDateRangeChange(startDate, e.target.value)}
        />

        <div className="sm:col-span-2">
          <AppleTextarea
            label={t("description")}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("grpDescPlaceholder")}
          />
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">{t("publishNotice")}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {t("publishNoticeSub")}
            </p>
          </div>
          <input
            type="checkbox"
            checked={isPublish}
            onChange={(e) => setIsPublish(e.target.checked)}
            className="h-5 w-5 accent-[var(--brand)]"
          />
        </div>

        {isPublish && (
          <AppleInput
            label={t("publishExpiryOptional")}
            type="date"
            value={publishExpired}
            onChange={(e) => setPublishExpired(e.target.value)}
          />
        )}
      </GlassCard>

      {/* Time Windows / Days */}
      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t("allowedDaysWindows")}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {t("restrictedWeekdays", { start: startDate || "...", end: endDate || "..." })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <AppleButton
              size="sm"
              variant="secondary"
              onClick={() =>
                setDays(
                  allowedWeekdays.map((w) => ({
                    dayName: w,
                    start24: "17:30",
                    end24: "20:00",
                  })),
                )
              }
            >
              <Calendar className="h-3.5 w-3.5" />
              {t("fillDateWeekdays")}
            </AppleButton>
            <AppleButton
              size="sm"
              variant="secondary"
              onClick={() =>
                setDays((prev) => [
                  ...prev,
                  {
                    dayName: allowedWeekdays[0] ?? "Monday",
                    start24: "17:30",
                    end24: "20:00",
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              {t("addDayRule")}
            </AppleButton>
          </div>
        </div>

        {days.map((d, idx) => (
          <div
            key={idx}
            className="grid gap-2 sm:grid-cols-12 items-center rounded-xl bg-[var(--bg-subtle)] p-2.5"
          >
            <div className="sm:col-span-4">
              <select
                value={d.dayName}
                onChange={(e) => {
                  const next = [...days];
                  next[idx] = { ...d, dayName: e.target.value };
                  setDays(next);
                }}
                className="h-9 w-full rounded-xl border apple-hairline bg-[var(--bg-elevated)] px-2.5 text-xs"
              >
                {allowedWeekdays.map((w) => (
                  <option key={w} value={w}>
                    {t(`day${w}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <AppleInput
                type="time"
                value={d.start24}
                onChange={(e) => {
                  const next = [...days];
                  next[idx] = { ...d, start24: e.target.value };
                  setDays(next);
                }}
              />
            </div>
            <div className="sm:col-span-4">
              <AppleInput
                type="time"
                value={d.end24}
                onChange={(e) => {
                  const next = [...days];
                  next[idx] = { ...d, end24: e.target.value };
                  setDays(next);
                }}
              />
            </div>
            <div className="sm:col-span-1 flex justify-end">
              <button
                type="button"
                onClick={() => setDays((p) => p.filter((_, i) => i !== idx))}
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[#ff3b30] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </GlassCard>

      {/* Member Assignment Picker */}
      <GlassCard className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            {t("assignedMembers", { count: Object.keys(selectedUsers).length })}
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {selectedEntries.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allSelectedAllowReject}
                  onChange={(e) => toggleAllowRejectAll(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#C6A033]"
                />
                {t("allowRejectAll")}
              </label>
            )}
            <button
              type="button"
              onClick={() => {
                const visibleSelected = filteredEmployees.every((e) =>
                  Boolean(selectedUsers[e.employee.id]),
                );
                if (visibleSelected && filteredEmployees.length > 0) {
                  setSelectedUsers((prev) => {
                    const next = { ...prev };
                    filteredEmployees.forEach((e) => delete next[e.employee.id]);
                    return next;
                  });
                } else {
                  setSelectedUsers((prev) => {
                    const next = { ...prev };
                    filteredEmployees.forEach((e) => {
                      if (!next[e.employee.id]) {
                        next[e.employee.id] = { isAllowReject: false, status: "approved" };
                      }
                    });
                    return next;
                  });
                }
              }}
              className="font-semibold text-[var(--link)] cursor-pointer"
            >
              {t("toggleVisible")}
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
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
            value={posFilter}
            onChange={(e) => setPosFilter(e.target.value)}
          >
            <option value="">{t("allPositions")}</option>
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </AppleSelect>
        </div>

        {loadingEmps ? (
          <p className="text-xs text-[var(--text-secondary)]">{t("loadingEmployees")}</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y apple-hairline">
            {filteredEmployees.map((e) => {
              const sel = selectedUsers[e.employee.id];
              const empName = e.profile?.name ?? t("employee");
              return (
                <div
                  key={e.employee.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 px-2"
                >
                  <label className="flex items-center gap-3 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(sel)}
                      onChange={() => toggleMember(e.employee.id)}
                      className="h-4 w-4 accent-[var(--brand)]"
                    />
                    <ProfileAvatar
                      src={e.profile?.profileUrl}
                      name={empName}
                      size="sm"
                    />
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {empName}
                      </span>
                      {e.employee.staffId && (
                        <span className="ml-1.5 text-[11px] text-[var(--text-secondary)]">
                          #{e.employee.staffId}
                        </span>
                      )}
                    </div>
                  </label>
                  {sel && (
                    <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sel.isAllowReject}
                        onChange={(ev) =>
                          setSelectedUsers((prev) => ({
                            ...prev,
                            [e.employee.id]: {
                              ...sel,
                              isAllowReject: ev.target.checked,
                              status: ev.target.checked
                                ? sel.initialAllowReject
                                  ? sel.status
                                  : "pending"
                                : "approved",
                            },
                          }))
                        }
                        className="h-3.5 w-3.5 accent-[#C6A033]"
                      />
                      {t("allowEmployeeDecline")}
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </form>
  );
}
