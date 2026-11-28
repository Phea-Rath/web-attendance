"use client";

import React, { useEffect, useState } from "react";
import { Award, Crown, Star, Trophy } from "lucide-react";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ProfileAvatar } from "@/components/ui/ProfileAvatar";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import {
  fetchEmployeesWithProfiles,
  fetchTopEmployeesOfMonth,
  type EmployeeWithProfile,
  type TopEmployeePeriod,
  type TopEmployeeScore,
} from "@/lib/firebase/repositories/employee";

export function TopEmployeesModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { activeCompany } = useCompany();
  const { t } = useI18n();
  const [period, setPeriod] = useState<TopEmployeePeriod>("this_month");
  const [scores, setScores] = useState<TopEmployeeScore[]>([]);
  const [employeesById, setEmployeesById] = useState<Record<string, EmployeeWithProfile>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !activeCompany?.id) return;
    let active = true;
    const companyId = activeCompany.id;
    queueMicrotask(() => {
      if (!active) return;
      setLoading(true);
      Promise.all([
        fetchTopEmployeesOfMonth(companyId, period),
        fetchEmployeesWithProfiles(companyId),
      ])
        .then(([topList, emps]) => {
          if (!active) return;
          const map: Record<string, EmployeeWithProfile> = {};
          emps.forEach((e) => {
            map[e.employee.id] = e;
          });
          setEmployeesById(map);
          setScores(topList);
        })
        .catch(console.error)
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [open, activeCompany?.id, period]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={t("topEmployees")}
      subtitle={activeCompany?.name ?? ""}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex justify-center">
          <SegmentedControl
            value={period}
            onChange={(val) => setPeriod(val)}
            options={[
              { value: "this_month", label: t("thisMonth") },
              { value: "last_month", label: t("lastMonth") },
            ]}
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
          </div>
        ) : scores.length === 0 ? (
          <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
            <Trophy className="mx-auto mb-2 h-8 w-8 text-[#C6A033]/60" />
            {t("noData")}
          </div>
        ) : (
          <div className="space-y-2.5">
            <Podium top={scores.slice(0, 3)} employeesById={employeesById} />
            {scores.slice(3, 15).map((item, i) => {
              const idx = i + 3;
              const info = employeesById[item.id];
              const name = info?.profile?.name ?? `Employee #${idx + 1}`;
              const medalColor =
                idx === 0
                  ? "bg-[#C6A033]/20 text-[#9c7813] dark:text-[#f5d061]"
                  : idx === 1
                    ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    : idx === 2
                      ? "bg-amber-700/15 text-amber-800 dark:bg-amber-600/20 dark:text-amber-300"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]";

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border apple-hairline bg-[var(--bg-subtle)] px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${medalColor}`}
                    >
                      {idx < 3 ? <Award className="h-4 w-4" /> : idx + 1}
                    </div>
                    <ProfileAvatar src={info?.profile?.profileUrl} name={name} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {info?.employee.staffId ? `${info.employee.staffId} · ` : ""}
                        {item.onTimeCount !== undefined ? `${item.onTimeCount} ${t("onTime")}` : ""}
                        {item.lateCount ? ` · ${item.lateCount} ${t("late")}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 rounded-full bg-[#C6A033]/15 px-2.5 py-1 text-xs font-semibold text-[#9c7813] dark:text-[#f5d061] tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span>{item.rateStar.toFixed(1)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}

const PODIUM_STYLE = {
  1: {
    frame: "bg-[#C6A033]",
    badge: "bg-[#C6A033] text-white",
    pedestal: "h-24 bg-gradient-to-b from-[#C6A033]/35 to-[#C6A033]/10",
    avatar: "2xl",
  },
  2: {
    frame: "bg-slate-300 dark:bg-slate-500",
    badge: "bg-slate-400 text-white dark:bg-slate-500",
    pedestal: "h-16 bg-gradient-to-b from-slate-300/50 to-slate-300/10 dark:from-slate-600/50 dark:to-slate-600/10",
    avatar: "xl",
  },
  3: {
    frame: "bg-amber-700/70 dark:bg-amber-500/70",
    badge: "bg-amber-700 text-white dark:bg-amber-600",
    pedestal: "h-12 bg-gradient-to-b from-amber-700/30 to-amber-700/5 dark:from-amber-600/30 dark:to-amber-600/5",
    avatar: "xl",
  },
} as const;

/** The top three on a podium (2nd, 1st, 3rd from left), with profile photos. */
function Podium({
  top,
  employeesById,
}: {
  top: TopEmployeeScore[];
  employeesById: Record<string, EmployeeWithProfile>;
}) {
  if (top.length === 0) return null;
  const slots: Array<{ item: TopEmployeeScore; rank: 1 | 2 | 3 }> = [];
  if (top[1]) slots.push({ item: top[1], rank: 2 });
  slots.push({ item: top[0], rank: 1 });
  if (top[2]) slots.push({ item: top[2], rank: 3 });

  return (
    <div className="flex items-end justify-center gap-3 pb-2 pt-4">
      {slots.map(({ item, rank }) => {
        const info = employeesById[item.id];
        const name = info?.profile?.name ?? `Employee #${rank}`;
        const style = PODIUM_STYLE[rank];
        return (
          <div key={item.id} className="flex w-1/3 max-w-[9rem] flex-col items-center">
            <div className="relative mb-2">
              {rank === 1 && (
                <Crown className="absolute -top-5 left-1/2 h-5 w-5 -translate-x-1/2 fill-[#C6A033] text-[#C6A033]" />
              )}
              {/* Medal-coloured frame around the photo. */}
              <div className={`rounded-full p-1 ${style.frame}`}>
                <ProfileAvatar
                  src={info?.profile?.profileUrl}
                  name={name}
                  size={style.avatar}
                />
              </div>
              <span
                className={`absolute -bottom-1 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full text-xs font-bold tabular-nums shadow ${style.badge}`}
              >
                {rank}
              </span>
            </div>
            <p className="mt-1 w-full truncate text-center text-sm font-semibold text-[var(--text-primary)]">
              {name}
            </p>
            <div className="mt-1 flex items-center gap-1 rounded-full bg-[#C6A033]/15 px-2 py-0.5 text-xs font-semibold text-[#9c7813] dark:text-[#f5d061] tabular-nums">
              <Star className="h-3 w-3 fill-current" />
              {item.rateStar.toFixed(1)}
            </div>
            <div className={`mt-2 w-full rounded-t-2xl ${style.pedestal}`} />
          </div>
        );
      })}
    </div>
  );
}
