"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { useAuth } from "@/providers/AuthProvider";
import {
  NOTIFICATIONS_UPDATED_EVENT,
  readNotificationHiddenSet,
  readNotificationSeenSet,
} from "@/lib/firebase/repositories/notification";
import { type RequestTypeCounts, countRequestTypes } from "@/lib/firebase/repositories/request";
import {
  type Branch,
  type Company,
  type SubscriptionPlan,
  branchFromMap,
  companyFromMap,
  requestFromMap,
  subscriptionPlanFromMap,
} from "@/types/models";
import {
  type Subscription,
  combineSubscriptions,
  getDaysRemaining,
  isSubscriptionExpired,
  resolveEffectiveBranchLimit,
  resolvePlanName,
  subscriptionFromMap,
} from "@/lib/domain/subscription";

const COMPANY_STORAGE_KEY = "chomnenh_company_id";

interface PendingCounts {
  notifications: number;
  joins: number;
  requests: number;
  requestsByType: RequestTypeCounts;
  attendanceReasons: number;
  shiftSwaps: number;
}

interface CompanyContextValue {
  companies: Company[];
  activeCompany: Company | null;
  selectCompany: (companyId: string) => void;
  subscriptions: Subscription[];
  combinedSubscription: Subscription | null;
  plans: SubscriptionPlan[];
  branches: Branch[];
  staffCount: number;
  activePlanName: string;
  userLimit: number;
  branchLimit: number;
  daysRemaining: number;
  isExpired: boolean;
  loadingCompanies: boolean;
  loadingSubscription: boolean;
  pendingCounts: PendingCounts;
}

const CompanyContext = createContext<CompanyContextValue | null>(null);

export function CompanyProvider({ children }: { children: React.ReactNode }) {
  const { user, settings } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadedUid, setLoadedUid] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loadedSubsCompanyId, setLoadedSubsCompanyId] = useState<string | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const latestNotifDocsRef = useRef<Array<{ id: string; data: Record<string, unknown> }>>([]);
  const [pendingCounts, setPendingCounts] = useState<PendingCounts>({
    notifications: 0,
    joins: 0,
    requests: 0,
    requestsByType: countRequestTypes([]),
    attendanceReasons: 0,
    shiftSwaps: 0,
  });

  useEffect(() => {
    queueMicrotask(() => {
      const saved = localStorage.getItem(COMPANY_STORAGE_KEY);
      if (saved) setSelectedId(saved);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      queueMicrotask(() => {
        setCompanies([]);
        setSubscriptions([]);
        setBranches([]);
        setLoadedUid(null);
      });
      return;
    }

    const q = query(collection(db, "companies"), where("created_by", "==", user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => companyFromMap(d.data(), d.id))
          .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
        setCompanies(list);
        setLoadedUid(user.uid);
      },
      () => {
        setLoadedUid(user.uid);
      },
    );
    return () => unsub();
  }, [user]);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "subscription_plans"),
      (snap) => {
        const list = snap.docs
          .map((d) => subscriptionPlanFromMap(d.data(), d.id))
          .sort((a, b) => a.userLimit - b.userLimit);
        setPlans(list);
      },
      () => {},
    );
    return () => unsub();
  }, []);

  const settingsCompanyId = settings?.companyId ?? null;
  const activeCompany = useMemo(() => {
    if (companies.length === 0) return null;
    const preferred = selectedId ?? settingsCompanyId;
    if (preferred) {
      const found = companies.find((c) => c.id === preferred);
      if (found) return found;
    }
    return companies[0];
  }, [companies, selectedId, settingsCompanyId]);

  const selectCompany = useCallback(
    (companyId: string) => {
      setSelectedId(companyId);
      if (typeof window !== "undefined") {
        localStorage.setItem(COMPANY_STORAGE_KEY, companyId);
      }
      if (user) {
        setDoc(doc(db, "settings", user.uid), { companyId }, { merge: true }).catch(() => {});
      }
    },
    [user],
  );

  // Realtime subscriptions, branches, and badges for active company
  useEffect(() => {
    const companyId = activeCompany?.id;
    if (!companyId) {
      queueMicrotask(() => {
        setSubscriptions([]);
        setLoadedSubsCompanyId(null);
        setBranches([]);
        setEmployeeIds([]);
        latestNotifDocsRef.current = [];
        setPendingCounts({
          notifications: 0,
          joins: 0,
          requests: 0,
          requestsByType: countRequestTypes([]),
          attendanceReasons: 0,
          shiftSwaps: 0,
        });
      });
      return;
    }

    const computeUnreadNotifications = () => {
      const localSeen = readNotificationSeenSet();
      const localHidden = readNotificationHiddenSet();
      return latestNotifDocsRef.current.filter((item) => {
        if (localHidden.has(item.id) || localSeen.has(item.id)) return false;
        const role = item.data.target_role as string | undefined;
        return !item.data.seen && (!role || role === "admin" || role === "all");
      }).length;
    };

    const handleNotifStorageUpdate = () => {
      setPendingCounts((prev) => ({
        ...prev,
        notifications: computeUnreadNotifications(),
      }));
    };
    if (typeof window !== "undefined") {
      window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleNotifStorageUpdate);
    }

    const unsubSubs = onSnapshot(
      query(collection(db, "subscriptions"), where("company_id", "==", companyId)),
      (snap) => {
        setSubscriptions(snap.docs.map((d) => subscriptionFromMap(d.data(), d.id)));
        setLoadedSubsCompanyId(companyId);
      },
      () => {
        setLoadedSubsCompanyId(companyId);
      },
    );

    const unsubBranches = onSnapshot(
      query(collection(db, "branches"), where("company_id", "==", companyId)),
      (snap) => {
        setBranches(
          snap.docs
            .map((d) => branchFromMap(d.data(), d.id))
            .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0)),
        );
      },
      () => {},
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, "notifications"), where("company_id", "==", companyId)),
      (snap) => {
        latestNotifDocsRef.current = snap.docs.map((d) => ({
          id: d.id,
          data: d.data() as Record<string, unknown>,
        }));
        setPendingCounts((prev) => ({
          ...prev,
          notifications: computeUnreadNotifications(),
        }));
      },
      () => {},
    );

    const unsubJoins = onSnapshot(
      query(
        collection(db, "join"),
        where("company_id", "==", companyId),
        where("status", "==", "pending"),
      ),
      (snap) => {
        setPendingCounts((prev) => ({ ...prev, joins: snap.size }));
      },
      () => {},
    );

    const unsubReasons = onSnapshot(
      query(
        collection(db, "attendance_requests"),
        where("company_id", "==", companyId),
        where("status", "==", "pending"),
      ),
      (snap) => {
        setPendingCounts((prev) => ({ ...prev, attendanceReasons: snap.size }));
      },
      () => {},
    );

    const unsubShiftSwaps = onSnapshot(
      query(
        collection(db, "shift_swaps"),
        where("company_id", "==", companyId),
        where("status", "==", "pending_owner"),
      ),
      (snap) => {
        setPendingCounts((prev) => ({ ...prev, shiftSwaps: snap.size }));
      },
      () => {},
    );

    const unsubEmps = onSnapshot(
      query(collection(db, "employee_in_company"), where("company_id", "==", companyId)),
      (snap) => {
        const ids = snap.docs
          .filter((d) => !d.data().is_deleted)
          .map((d) => d.id);
        setEmployeeIds(ids);
      },
      () => {},
    );

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleNotifStorageUpdate);
      }
      unsubSubs();
      unsubBranches();
      unsubNotifs();
      unsubJoins();
      unsubReasons();
      unsubShiftSwaps();
      unsubEmps();
    };
  }, [activeCompany?.id]);

  useEffect(() => {
    if (employeeIds.length === 0) {
      queueMicrotask(() => {
        setPendingCounts((prev) => ({
          ...prev,
          requests: 0,
          requestsByType: countRequestTypes([]),
        }));
      });
      return;
    }

    const chunks: string[][] = [];
    for (let i = 0; i < employeeIds.length; i += 30) {
      chunks.push(employeeIds.slice(i, i + 30));
    }
    const typesByChunk: Record<number, Array<string | null | undefined>> = {};
    const unsubs = chunks.map((chunk, idx) =>
      onSnapshot(
        query(
          collection(db, "requests"),
          where("employee_in_company_id", "in", chunk),
          where("status", "==", "pending"),
        ),
        (snap) => {
          typesByChunk[idx] = snap.docs.map((d) => requestFromMap(d.data(), d.id).type);
          const types = Object.values(typesByChunk).flat();
          setPendingCounts((prev) => ({
            ...prev,
            requests: types.length,
            requestsByType: countRequestTypes(types),
          }));
        },
        () => {},
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [employeeIds]);

  const combinedSubscription = useMemo(
    () => combineSubscriptions(subscriptions, activeCompany?.id ?? ""),
    [subscriptions, activeCompany?.id],
  );

  const isExpired = useMemo(
    () => isSubscriptionExpired(combinedSubscription),
    [combinedSubscription],
  );

  const daysRemaining = useMemo(
    () => getDaysRemaining(combinedSubscription),
    [combinedSubscription],
  );

  const userLimit = combinedSubscription?.userLimit ?? 5;
  const activePlanName = resolvePlanName(userLimit);
  const branchLimit = useMemo(
    () => resolveEffectiveBranchLimit(combinedSubscription, plans),
    [combinedSubscription, plans],
  );

  const loadingCompanies = Boolean(user && loadedUid !== user.uid);
  const loadingSubscription = Boolean(activeCompany?.id && loadedSubsCompanyId !== activeCompany.id);

  return (
    <CompanyContext.Provider
      value={{
        companies,
        activeCompany,
        selectCompany,
        subscriptions,
        combinedSubscription,
        plans,
        branches,
        staffCount: employeeIds.length,
        activePlanName,
        userLimit,
        branchLimit,
        daysRemaining,
        isExpired,
        loadingCompanies,
        loadingSubscription,
        pendingCounts,
      }}
    >
      {children}
    </CompanyContext.Provider>
  );
}

export function useCompany() {
  const ctx = useContext(CompanyContext);
  if (!ctx) throw new Error("useCompany must be used within CompanyProvider");
  return ctx;
}
