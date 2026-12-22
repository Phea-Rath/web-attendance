"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Save, Search } from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  fetchBranchMemberIds,
  fetchBranchesForCompany,
  setBranchMembersCF,
} from "@/lib/firebase/repositories/branch";
import {
  fetchEmployeesWithProfiles,
  type EmployeeWithProfile,
} from "@/lib/firebase/repositories/employee";
import { ApiRejectedError } from "@/lib/api/client";
import type { Branch } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { AppleInput } from "@/components/ui/AppleInput";
import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";

export default function BranchMembersPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [employees, setEmployees] = useState<EmployeeWithProfile[]>([]);
  const [initialSelected, setInitialSelected] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!activeCompany?.id || !params.id) return;
    const companyId = activeCompany.id;
    const branchId = params.id;
    queueMicrotask(() => {
      setLoading(true);
      Promise.all([
        fetchBranchesForCompany(companyId),
        fetchEmployeesWithProfiles(companyId),
        fetchBranchMemberIds(companyId, branchId),
      ])
        .then(([bList, emps, memberIds]) => {
          setBranch(bList.find((b) => b.id === branchId) ?? null);
          setEmployees(emps);
          const initial = new Set(memberIds);
          setInitialSelected(initial);
          setSelected(new Set(initial));
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    });
  }, [activeCompany?.id, params.id]);

  const isDirty = useMemo(() => {
    if (selected.size !== initialSelected.size) return true;
    for (const id of selected) {
      if (!initialSelected.has(id)) return true;
    }
    return false;
  }, [selected, initialSelected]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) => {
      const name = e.profile?.name?.toLowerCase() ?? "";
      const staffId = e.employee.staffId?.toLowerCase() ?? "";
      return name.includes(q) || staffId.includes(q);
    });
  }, [employees, search]);

  const handleSave = async () => {
    if (!activeCompany?.id || !params.id) return;
    setSaving(true);
    try {
      await setBranchMembersCF(
        activeCompany.id,
        params.id,
        Array.from(selected),
        lang,
      );
      toast.success(t("branchMembersSaved"));
      router.push("/branches");
    } catch (err) {
      toast.error(err instanceof ApiRejectedError ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/branches"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("backToPage", { page: t("branches") })}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {branch?.name ?? t("branch")} — {t("members")}
          </h1>
        </div>
        <AppleButton onClick={handleSave} loading={saving} disabled={!isDirty}>
          <Save className="h-4 w-4" />
          {isDirty ? t("saveChangesCount", { count: selected.size }) : t("savedCount", { count: selected.size })}
        </AppleButton>
      </div>

      <GlassCard padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-52">
            <AppleInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchEmployees")}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="flex gap-2">
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() =>
                setSelected(new Set(employees.map((e) => e.employee.id)))
              }
            >
              {t("selectAllMsg")}
            </AppleButton>
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </AppleButton>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <div className="flex justify-center py-16">
          <ChomnenhLoader />
        </div>
      ) : (
        <GlassCard padding="sm" className="divide-y apple-hairline">
          {filtered.map((item) => {
            const checked = selected.has(item.employee.id);
            return (
              <label
                key={item.employee.id}
                className="flex items-center justify-between gap-3 py-3 px-2 cursor-pointer hover:bg-[var(--bg-subtle)] rounded-xl"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ProfileAvatar
                    src={item.profile?.profileUrl}
                    name={item.profile?.name}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {item.profile?.name ?? t("employee")}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {item.employee.staffId ? `#${item.employee.staffId}` : item.profile?.phone ?? ""}
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (next.has(item.employee.id)) next.delete(item.employee.id);
                      else next.add(item.employee.id);
                      return next;
                    });
                  }}
                  className="h-5 w-5 accent-[var(--brand)]"
                />
              </label>
            );
          })}
        </GlassCard>
      )}
    </div>
  );
}
