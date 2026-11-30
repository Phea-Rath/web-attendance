"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarClock,
  CheckCheck,
  Clock3,
  FileText,
  Megaphone,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useCompany } from "@/providers/CompanyProvider";
import { useI18n } from "@/providers/I18nProvider";
import { useToast } from "@/providers/ToastProvider";
import {
  NOTIFICATIONS_UPDATED_EVENT,
  clearNotifications,
  deleteNotificationById,
  fetchNotificationsByCompany,
  markAllNotificationsSeen,
  markNotificationSeen,
  readNotificationHiddenSet,
  readNotificationSeenSet,
} from "@/lib/firebase/repositories/notification";
import { fetchEmployeesWithProfiles } from "@/lib/firebase/repositories/employee";
import { fetchJoinRequests } from "@/lib/firebase/repositories/join";
import {
  fetchRequestsForEmployees,
  normalizeRequestType,
} from "@/lib/firebase/repositories/request";
import { fetchAttendanceRequestsByCompany } from "@/lib/firebase/repositories/attendance";
import { subscribeCompanyShiftSwaps } from "@/lib/firebase/repositories/shiftSwap";
import { formatDateTimeDisplay } from "@/lib/utils/time";
import type { NotificationItem, ShiftSwap } from "@/types/models";
import { GlassCard } from "@/components/ui/GlassCard";
import { AppleButton } from "@/components/ui/AppleButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";

type NotifCategory =
  | "all"
  | "attendance"
  | "leave"
  | "overtime"
  | "schedule"
  | "announcement";

function categorizeNotification(n: NotificationItem): NotifCategory {
  const t = `${n.category ?? ""} ${n.type ?? ""}`.toLowerCase();
  if (t.includes("leave") || t.includes("ooo") || t.includes("out_of_office")) return "leave";
  if (t.includes("overtime") || t.includes("over_time") || t.includes("ot")) return "overtime";
  if (t.includes("schedule") || t.includes("shift") || t.includes("swap")) return "schedule";
  if (t.includes("news") || t.includes("holiday") || t.includes("event") || t.includes("announcement")) {
    return "announcement";
  }
  return "attendance";
}

function getNotificationRoute(n: NotificationItem): string | null {
  const dataRoute = n.data?.route;
  if (typeof dataRoute === "string" && dataRoute) return dataRoute;
  const sourceId = typeof n.data?.sourceId === "string" ? n.data.sourceId : undefined;
  const t = (n.type ?? "").toLowerCase();
  if (t.includes("join")) return "/employees?tab=joins";
  if (t.includes("swap")) return "/shift-swaps";
  if (t.includes("device")) return "/login-devices";
  if (t.includes("reason") || t.includes("missing") || t.includes("attendance_request")) {
    return "/missing-attendances";
  }
  if (t.includes("leave") || t.includes("over_time") || t.includes("overtime") || t.includes("out_of_office") || t.includes("request")) {
    return sourceId ? `/requests/${sourceId}` : "/requests";
  }
  if (t.includes("schedule") || t.includes("shift")) return "/schedules";
  if (t.includes("news")) return sourceId ? `/news/${sourceId}` : "/news";
  if (t.includes("holiday") || t.includes("event") || t.includes("birthday")) return "/holidays";
  if (t.includes("attendance")) return "/attendances";
  return null;
}

export default function NotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const { activeCompany } = useCompany();
  const { lang, t } = useI18n();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [virtualItems, setVirtualItems] = useState<NotificationItem[]>([]);
  const [shiftSwaps, setShiftSwaps] = useState<ShiftSwap[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<NotifCategory>("all");
  const [seenIds, setSeenIds] = useState<Set<string>>(() => readNotificationSeenSet());
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => readNotificationHiddenSet());

  const loadData = useCallback(async () => {
    if (!activeCompany?.id) return;
    setLoading(true);
    try {
      const [notifs, joins, emps, attReqs] = await Promise.all([
        fetchNotificationsByCompany(activeCompany.id),
        fetchJoinRequests(activeCompany.id).catch(() => []),
        fetchEmployeesWithProfiles(activeCompany.id).catch(() => []),
        fetchAttendanceRequestsByCompany(activeCompany.id).catch(() => []),
      ]);
      setItems(notifs);

      const eicIds = emps.map((e) => e.employee.id);
      const reqs = eicIds.length
        ? await fetchRequestsForEmployees(eicIds).catch(() => [])
        : [];
      const empByEic = new Map(emps.map((e) => [e.employee.id, e]));

      const derived: NotificationItem[] = [];

      joins
        .filter((j) => j.status === "pending" && !j.seen)
        .forEach((j) => {
          derived.push({
            id: `virtual-join-${j.id}`,
            companyId: activeCompany.id,
            category: "attendance",
            title: t("ntfPendingJoin"),
            body: j.reason || t("ntfJoinBody", { company: activeCompany.name ?? "" }),
            type: "join_request",
            targetRole: "admin",
            seen: false,
            createdAt: j.createdAt,
            data: { route: "/employees?tab=joins" },
          });
        });

      reqs
        .filter((r) => r.status === "pending")
        .slice(0, 20)
        .forEach((r) => {
          const emp = r.employeeInCompanyId ? empByEic.get(r.employeeInCompanyId) : undefined;
          const empName = emp?.profile?.name ?? t("employee");
          const normType = normalizeRequestType(r.type);
          derived.push({
            id: `virtual-req-${r.id}`,
            companyId: activeCompany.id,
            category: normType === "over_time" ? "overtime" : "leave",
            title: t("pendingType", { type: t(normType === "over_time" ? "overtime" : normType === "out_of_office" ? "outOfOfficeShort" : "leave") }),
            body: `${empName}: ${r.employeeReason || t("awaitingApproval")}`,
            type: normType,
            targetRole: "admin",
            seen: Boolean(r.seen),
            createdAt: r.createdAt,
            data: { sourceId: r.id, route: `/requests/${r.id}` },
          });
        });

      attReqs
        .filter((a) => a.status === "pending")
        .slice(0, 20)
        .forEach((a) => {
          derived.push({
            id: `virtual-reason-${a.id}`,
            companyId: activeCompany.id,
            category: "attendance",
            title: t("ntfPendingReason"),
            body: a.feedback || t("ntfReasonBody", { type: a.checkType === "out" ? t("checkOut") : a.checkType === "in" ? t("checkIn") : t("reason") }),
            type: "attendance_request",
            targetRole: "admin",
            seen: false,
            createdAt: a.createdAt,
            data: { route: "/missing-attendances" },
          });
        });

      setVirtualItems(derived);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [activeCompany, toast, t]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
  }, [loadData]);

  useEffect(() => {
    if (!activeCompany?.id) return;
    return subscribeCompanyShiftSwaps(activeCompany.id, ["pending_admin"], setShiftSwaps);
  }, [activeCompany?.id]);

  useEffect(() => {
    const syncLocal = () => {
      setSeenIds(readNotificationSeenSet());
      setHiddenIds(readNotificationHiddenSet());
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, syncLocal);
    return () => window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, syncLocal);
  }, []);

  const swapItems = useMemo<NotificationItem[]>(() => {
    if (!activeCompany?.id) return [];
    return shiftSwaps
      .filter((s) => s.status === "pending_admin")
      .map((s) => ({
        id: `virtual-swap-${s.id}`,
        companyId: activeCompany.id,
        category: "schedule",
        title: t("ntfSwapAwaiting"),
        body: `${s.requesterName ?? t("employee")} ↔ ${s.targetName ?? t("peer")} (${s.startDate ?? ""})`,
        type: "shift_swap",
        targetRole: "admin",
        seen: false,
        createdAt: s.createdAt,
        data: { route: "/shift-swaps" },
      }));
  }, [shiftSwaps, activeCompany, t]);

  const mergedItems = useMemo(() => {
    const all = [...items, ...virtualItems, ...swapItems].filter((n) => {
      if (hiddenIds.has(n.id)) return false;
      const role = (n.targetRole ?? "").toLowerCase();
      if (role && role !== "admin" && role !== "all" && role !== "company") {
        return false;
      }
      return true;
    });
    return all.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  }, [items, virtualItems, swapItems, hiddenIds]);

  const categoryCounts = useMemo(() => {
    const counts: Record<NotifCategory, number> = {
      all: mergedItems.length,
      attendance: 0,
      leave: 0,
      overtime: 0,
      schedule: 0,
      announcement: 0,
    };
    mergedItems.forEach((n) => {
      counts[categorizeNotification(n)] += 1;
    });
    return counts;
  }, [mergedItems]);

  const filtered = useMemo(() => {
    if (category === "all") return mergedItems;
    return mergedItems.filter((n) => categorizeNotification(n) === category);
  }, [mergedItems, category]);

  const isUnread = (n: NotificationItem) => !n.seen && !seenIds.has(n.id);

  const handleMarkAllSeen = async () => {
    await markAllNotificationsSeen(items);
    setItems((prev) => prev.map((n) => ({ ...n, seen: true })));
    setSeenIds(readNotificationSeenSet());
    toast.success(t("ntfAllRead"));
  };

  const handleClear = async () => {
    await clearNotifications(items);
    setItems([]);
    setHiddenIds(readNotificationHiddenSet());
    toast.success(t("ntfCleared"));
  };

  const handleOpenNotification = async (n: NotificationItem) => {
    if (!n.id.startsWith("virtual-") && isUnread(n)) {
      await markNotificationSeen(n.id);
      setItems((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, seen: true } : x)),
      );
      setSeenIds(readNotificationSeenSet());
    }
    const route = getNotificationRoute(n);
    if (route) {
      router.push(route);
    }
  };

  const getCategoryIcon = (cat: NotifCategory, type?: string | null) => {
    if ((type ?? "").toLowerCase().includes("join")) {
      return <UserPlus className="h-4 w-4 text-[#007aff]" />;
    }
    switch (cat) {
      case "leave":
        return <FileText className="h-4 w-4 text-[#ff9f0a]" />;
      case "overtime":
        return <Clock3 className="h-4 w-4 text-[#34c759]" />;
      case "schedule":
        return <CalendarClock className="h-4 w-4 text-[#af52de]" />;
      case "announcement":
        return <Megaphone className="h-4 w-4 text-[#C6A033]" />;
      default:
        return <Bell className="h-4 w-4 text-[#007aff]" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {t("notifications")}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("ntfSubtitle", { company: activeCompany?.name ?? t("yourCompany") })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={handleMarkAllSeen}
            disabled={items.length === 0}
          >
            <CheckCheck className="h-4 w-4" />
            {t("markAllRead")}
          </AppleButton>
          <AppleButton
            variant="danger"
            size="sm"
            onClick={handleClear}
            disabled={items.length === 0}
          >
            <Trash2 className="h-4 w-4" />
            {t("clearAll")}
          </AppleButton>
        </div>
      </div>

      <SegmentedControl
        value={category}
        onChange={(v) => setCategory(v as NotifCategory)}
        options={[
          { value: "all", label: `${t("all")} (${categoryCounts.all})` },
          { value: "attendance", label: `${t("attendance")} (${categoryCounts.attendance})` },
          { value: "leave", label: `${t("leave")} (${categoryCounts.leave})` },
          { value: "overtime", label: `${t("overtime")} (${categoryCounts.overtime})` },
          { value: "schedule", label: `${t("schedules")} (${categoryCounts.schedule})` },
          { value: "announcement", label: `${t("news")} (${categoryCounts.announcement})` },
        ]}
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1A2B4C]/25 border-t-[#C6A033]" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-7 w-7" />}
          title={t("noNotifications")}
          subtitle={t("allCaughtUp")}
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => {
            const cat = categorizeNotification(n);
            const unread = isUnread(n);
            const route = getNotificationRoute(n);
            const isVirtual = n.id.startsWith("virtual-");
            return (
              <GlassCard
                key={n.id}
                padding="sm"
                className={`flex items-start justify-between gap-4 transition-all ${
                  route ? "cursor-pointer hover:ring-1 hover:ring-[#C6A033]/50" : ""
                } ${unread ? "border-l-4 border-l-[#007aff]" : ""}`}
                onClick={() => void handleOpenNotification(n)}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-subtle)]">
                    {getCategoryIcon(cat, n.type)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {n.title}
                      </p>
                      {unread && <StatusBadge label={t("newBadge")} tone="blue" />}
                      {isVirtual && <StatusBadge label={t("actionBadge")} tone="gold" />}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {n.body}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {formatDateTimeDisplay(n.createdAt, lang)}
                    </p>
                  </div>
                </div>
                {!isVirtual && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await deleteNotificationById(n.id);
                      setItems((prev) => prev.filter((x) => x.id !== n.id));
                      setHiddenIds(readNotificationHiddenSet());
                    }}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[#ff3b30]/10 hover:text-[#ff3b30]"
                    title={t("dismiss")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
