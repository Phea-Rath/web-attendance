"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Mail,
  Phone,
  Save,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchEmployeeWithProfileById,
  softDeleteEmployee,
  updateEmployeeRecord,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { fetchDepartments, fetchPositions } from "@/lib/firebase/repositories/org";
import {
  fetchDailySchedulesForCompany,
  fetchScheduleOverrides,
  fetchShiftsByIds,
  fetchShiftsForDailies,
  fetchTimeSchedules,
} from "@/lib/firebase/repositories/schedule";
import { callFunction } from "@/lib/api/client";
import { formatDateDisplay, toYmd } from "@/lib/utils/time";
import type {
  DailySchedule,
  Department,
  Position,
  ScheduleOverride,
  Shift,
  TimeSchedule,
} from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleInput, AppleSelect } from "@/components/ui/AppleInput";
import { AppleButton } from "@/components/ui/AppleButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

export default function EmployeeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [data, setData] = useState<EmployeeWithProfile | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [empDailies, setEmpDailies] = useState<DailySchedule[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSchedule[]>([]);
  // Approved shift swaps (schedule_overrides) around today, with what they refer to.
  const [swaps, setSwaps] = useState<{
    overrides: ScheduleOverride[];
    shiftById: Record<string, Shift>;
    nameByEic: Record<string, string>;
  }>({ overrides: [], shiftById: {}, nameByEic: {} });

  // Form fields
  const [staffId, setStaffId] = useState("");
  const [salary, setSalary] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [positionId, setPositionId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [startWorkDate, setStartWorkDate] = useState("");
  const [endWorkDate, setEndWorkDate] = useState("");

  useEffect(() => {
    if (!params.id || !activeCompany?.id) return;
    const eicId = params.id;
    const companyId = activeCompany.id;
    queueMicrotask(() => {
      setLoading(true);
      Promise.all([
        fetchEmployeeWithProfileById(eicId),
        fetchDepartments(),
        fetchPositions(),
        fetchDailySchedulesForCompany(companyId),
        fetchTimeSchedules(),
      ])
        .then(async ([empRes, depts, poss, allDailies, slots]) => {
          setData(empRes);
          setDepartments(depts);
          setPositions(poss);
          setTimeSlots(slots);

          if (empRes) {
            const e = empRes.employee;
            setStaffId(e.staffId ?? "");
            setSalary(e.salary !== null && e.salary !== undefined ? String(e.salary) : "");
            setDepartmentId(e.departmentId ?? "");
            setPositionId(e.positionId ?? "");
            setIsActive(e.isActive);
            setStartWorkDate(e.startWorkDate ? toYmd(e.startWorkDate) : "");
            setEndWorkDate(e.endWorkDate ? toYmd(e.endWorkDate) : "");

            const mine = allDailies.filter((d) => d.employeeInCompanyId === e.id);
            setEmpDailies(mine);
            if (mine.length > 0) {
              const sList = await fetchShiftsForDailies(mine.map((m) => m.id));
              setShifts(sList);
            }

            // Approved swaps from 7 days ago to 30 days ahead; best effort only.
            try {
              const from = new Date();
              from.setDate(from.getDate() - 7);
              const to = new Date();
              to.setDate(to.getDate() + 30);
              const mineOverrides = (
                await fetchScheduleOverrides(companyId, toYmd(from), toYmd(to))
              ).filter((o) => o.employeeInCompanyId === e.id);
              const shiftIds = mineOverrides.flatMap((o) => [
                ...o.remove,
                ...o.add.map((a) => a.shiftId),
              ]);
              const otherEics = Array.from(
                new Set(
                  mineOverrides.flatMap((o) =>
                    o.add.map((a) => a.forEmployeeInCompanyId ?? ""),
                  ),
                ),
              ).filter((id) => id && id !== e.id);
              const [shiftById, others] = await Promise.all([
                fetchShiftsByIds(shiftIds),
                Promise.all(otherEics.map((id) => fetchEmployeeWithProfileById(id))),
              ]);
              const nameByEic: Record<string, string> = {};
              otherEics.forEach((id, i) => {
                nameByEic[id] = others[i]?.profile?.name ?? others[i]?.employee.staffId ?? id;
              });
              setSwaps({ overrides: mineOverrides, shiftById, nameByEic });
            } catch (err) {
              console.error("Employee swaps load error:", err);
            }
          }
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [params.id, activeCompany?.id, user?.uid]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    try {
      await updateEmployeeRecord(data.employee.id, {
        staffId: staffId.trim() || null,
        salary: salary.trim() ? Number(salary) : null,
        departmentId: departmentId || null,
        positionId: positionId || null,
        isActive,
        startWorkDate: startWorkDate ? new Date(`${startWorkDate}T00:00:00`) : null,
        endWorkDate: endWorkDate ? new Date(`${endWorkDate}T00:00:00`) : null,
      });
      toast.success(t("empProfileUpdated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const isPasswordAccount = Boolean(
    (user?.email || user?.phoneNumber) &&
      user.providerData.every(
        (p) => p.providerId !== "google.com" && p.providerId !== "apple.com",
      ),
  );

  const handleSoftDelete = async (password?: string) => {
    if (!data) return;
    setDeleting(true);
    try {
      if (isPasswordAccount && user?.email) {
        await callFunction("loginEmailUserAdmin", {
          body: { email: user.email, password: password ?? "", role: "admin" },
          includeAuth: false,
          lang,
        });
      } else if (isPasswordAccount && user?.phoneNumber) {
        await callFunction("loginPhoneUserAdmin", {
          body: {
            phoneNumber: user.phoneNumber,
            password: password ?? "",
            role: "admin",
          },
          includeAuth: false,
          lang,
        });
      }
      await softDeleteEmployee(data.employee.id);
      toast.success(t("empRemoved"));
      setDeleteModalOpen(false);
      router.replace("/employees");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <ChomnenhLoader />
      </div>
    );
  }

  if (!data) {
    return (
      <GlassCard className="py-12 text-center">
        <p className="text-sm text-[var(--text-secondary)]">{t("empNotFound")}</p>
        <Link href="/employees" className="mt-3 inline-block text-xs font-semibold text-[#007aff]">
          ← Back to Employees
        </Link>
      </GlassCard>
    );
  }

  const slotMap = Object.fromEntries(timeSlots.map((s) => [s.id, s]));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/employees"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToPage", { page: t("employees") })}
        </Link>

        <AppleButton
          variant="danger"
          size="sm"
          onClick={() => setDeleteModalOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("removeEmployee")}
        </AppleButton>
      </div>

      {/* Header Profile Card */}
      <GlassCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-full ${
              data.profile?.profileUrl
                ? "bg-transparent"
                : "bg-[#1A2B4C] text-lg font-bold text-white"
            }`}
          >
            {data.profile?.profileUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.profile.profileUrl}
                alt={data.profile.name ?? t("employee")}
                className="h-full w-full object-cover"
              />
            ) : (
              (data.profile?.name ?? "EM").slice(0, 2).toUpperCase()
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                {data.profile?.name ?? t("employee")}
              </h1>
              <StatusBadge
                label={isActive ? t("statusActive") : t("statusInactive")}
                tone={isActive ? "green" : "red"}
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-4 text-xs text-[var(--text-secondary)]">
              {data.profile?.sex && (
                <span className="capitalize">
                  {t("genderValue", { gender: data.profile.sex })}
                </span>
              )}
              {data.profile?.email && (
                <span className="flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" /> {data.profile.email}
                </span>
              )}
              {data.profile?.phone && (
                <span className="flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> {data.profile.phone}
                </span>
              )}
              {data.profile?.dateOfBirth && (
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> DOB:{" "}
                  {formatDateDisplay(data.profile.dateOfBirth, lang)}
                </span>
              )}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Edit Form */}
      <GlassCard>
        <h2 className="text-base font-bold text-[var(--text-primary)] mb-4">
          {t("employmentDetails")}
        </h2>
        <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
          <AppleInput
            label={t("staffId")}
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            placeholder={t("egStaffId12")}
          />
          <AppleInput
            label={t("salaryUsd")}
            type="number"
            value={salary}
            onChange={(e) => setSalary(e.target.value)}
            placeholder="0.00"
          />
          <AppleSelect
            label={t("department")}
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">{t("unassignedOption")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </AppleSelect>
          <AppleSelect
            label={t("position")}
            value={positionId}
            onChange={(e) => setPositionId(e.target.value)}
          >
            <option value="">{t("unassignedOption")}</option>
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </AppleSelect>
          <AppleInput
            label={t("startWorkDate")}
            type="date"
            value={startWorkDate}
            onChange={(e) => setStartWorkDate(e.target.value)}
          />
          <AppleInput
            label={t("endWorkDateOptional")}
            type="date"
            value={endWorkDate}
            onChange={(e) => setEndWorkDate(e.target.value)}
          />

          <div className="sm:col-span-2 flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t("activeStatus")}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {t("inactiveCannotCheckIn")}
              </p>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 accent-[#1A2B4C]"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end pt-2">
            <AppleButton type="submit" loading={saving}>
              <Save className="h-4 w-4" />
              {t("saveChanges")}
            </AppleButton>
          </div>
        </form>
      </GlassCard>

      {/* Assigned Schedule Summary */}
      <GlassCard>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {t("weeklySchedule")}
          </h2>
          <Link href={`/schedules/shifts?emp=${data.employee.id}`}>
            <AppleButton size="sm" variant="secondary">
              {t("editSchedule")}
            </AppleButton>
          </Link>
        </div>
        {empDailies.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            {t("noShiftsAssigned")}
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {empDailies.map((d) => {
              const dayShifts = shifts.filter((s) => s.dailyId === d.id);
              return (
                <div
                  key={d.id}
                  className="rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3 text-xs"
                >
                  <p className="font-bold text-[var(--text-primary)]">
                    {d.dayName} ({d.workingHour ?? 0}h)
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[var(--text-secondary)] tabular-nums">
                    {dayShifts.map((s) => {
                      const slot = s.timeId ? slotMap[s.timeId] : undefined;
                      return (
                        <li key={s.id}>
                          {slot ? `${slot.startTime} - ${slot.endTime}` : t("shift")}
                          {s.note ? ` (${s.note})` : ""}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      <GlassCard>
        <h2 className="mb-4 text-base font-bold text-[var(--text-primary)]">
          {t("empApprovedSwapsTitle")}
        </h2>
        {swaps.overrides.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">{t("empNoApprovedSwaps")}</p>
        ) : (
          <ul className="space-y-2 text-xs tabular-nums">
            {[...swaps.overrides]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((o) => {
                const timeOf = (shiftId: string) => {
                  const sh = swaps.shiftById[shiftId];
                  const slot = sh?.timeId ? slotMap[sh.timeId] : undefined;
                  return slot ? `${slot.startTime} - ${slot.endTime}` : t("shift");
                };
                return (
                  <li
                    key={o.id}
                    className="rounded-2xl border apple-hairline bg-[var(--bg-subtle)] p-3"
                  >
                    <p className="font-bold text-[var(--text-primary)]">{o.date}</p>
                    <ul className="mt-1 space-y-0.5 text-[var(--text-secondary)]">
                      {o.remove.map((id) => (
                        <li key={`r-${id}`}>{t("empSwapHandedOver", { time: timeOf(id) })}</li>
                      ))}
                      {o.add.map((a) => {
                        const name = a.forEmployeeInCompanyId
                          ? swaps.nameByEic[a.forEmployeeInCompanyId]
                          : undefined;
                        return (
                          <li key={`a-${a.shiftId}`}>
                            {name
                              ? t("empSwapCovering", { name, time: timeOf(a.shiftId) })
                              : t("empSwapTookShift", { time: timeOf(a.shiftId) })}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
          </ul>
        )}
      </GlassCard>

      <ConfirmDialog
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleSoftDelete}
        title={t("removeEmployee")}
        message={t("removeEmployeeConfirm", { name: data.profile?.name ?? t("thisEmployee"), company: activeCompany?.name ?? "" })}
        confirmLabel={t("removeEmployee")}
        destructive
        requirePassword={isPasswordAccount}
        loading={deleting}
      />
    </div>
  );
}
