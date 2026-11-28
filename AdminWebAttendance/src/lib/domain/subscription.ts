import { parseFirestoreDate, type SubscriptionPlan } from "@/types/models";

export interface Subscription {
  id: string;
  amount: number;
  bank: string;
  companyId: string;
  createdAt?: Date | null;
  isActive: number;
  section: string;
  startDate?: Date | null;
  term: string;
  transactionId?: string | null;
  userLimit: number;
  branchLimit?: number | null;
  updatedAt?: Date | null;
  customEndDate?: Date | null;
}

export function subscriptionFromMap(map: Record<string, unknown>, id: string): Subscription {
  const num = (v: unknown, def = 0) => {
    if (typeof v === "number") return v;
    if (typeof v === "string") {
      const parsed = Number(v);
      return Number.isFinite(parsed) ? parsed : def;
    }
    return def;
  };
  const intVal = (v: unknown, def = 0) => {
    if (typeof v === "number") return Math.trunc(v);
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "string") {
      const parsed = parseInt(v, 10);
      return Number.isFinite(parsed) ? parsed : def;
    }
    return def;
  };
  const rawBranchLimit = map.branch_limit ?? map.branchLimit;
  return {
    id,
    amount: num(map.amount ?? map.price, 0),
    bank: String(map.bank ?? ""),
    companyId: String(map.company_id ?? map.companyId ?? ""),
    createdAt: parseFirestoreDate(map.created_at ?? map.createdAt),
    isActive: intVal(map.is_active ?? map.isActive, 1),
    section: String(map.section ?? "month"),
    startDate: parseFirestoreDate(map.start_date ?? map.startDate),
    term: String(map.term ?? "1"),
    transactionId: (map.transaction_id ?? map.transactionId ?? map.transection_id ?? map.transectionId)?.toString() ?? null,
    userLimit: intVal(map.user_limit ?? map.userLimit, 30),
    branchLimit: rawBranchLimit !== undefined && rawBranchLimit !== null ? intVal(rawBranchLimit, 1) : null,
    updatedAt: parseFirestoreDate(map.updated_at ?? map.updatedAt),
  };
}

export function resolvePlanName(userLimit: number): string {
  if (userLimit > 60) return "Premium";
  if (userLimit > 30 && userLimit <= 60) return "Platinum";
  if (userLimit > 5 && userLimit <= 30) return "Standard";
  return "Basic";
}

export function calculateEndDateFrom(start: Date, term: string, section: string): Date {
  const termInt = parseInt(term, 10) || 1;
  const sec = section.trim().toLowerCase();
  const next = new Date(start.getTime());
  if (sec === "year" || sec === "years" || sec === "annual") {
    next.setFullYear(next.getFullYear() + termInt);
  } else if (sec === "day" || sec === "days") {
    next.setDate(next.getDate() + termInt);
  } else if (sec === "week" || sec === "weeks") {
    next.setDate(next.getDate() + termInt * 7);
  } else {
    next.setMonth(next.getMonth() + termInt);
  }
  return next;
}

export function getSubscriptionEndDate(sub: Subscription): Date | null {
  if (sub.customEndDate) return sub.customEndDate;
  if (!sub.startDate) return null;
  return calculateEndDateFrom(sub.startDate, sub.term, sub.section);
}

export function isSubscriptionExpired(sub: Subscription | null, now = new Date()): boolean {
  if (!sub) return true;
  if (sub.isActive !== 1) return true;
  const end = getSubscriptionEndDate(sub);
  if (!end) return false;
  return now.getTime() > end.getTime();
}

export function getDaysRemaining(sub: Subscription | null, now = new Date()): number {
  if (!sub) return 0;
  const end = getSubscriptionEndDate(sub);
  if (!end) return 0;
  const diff = end.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function combineSubscriptions(subs: Subscription[], companyId = "", now = new Date()): Subscription | null {
  if (subs.length === 0) return null;
  const sorted = [...subs].sort((a, b) => {
    const aStart = (a.startDate ?? a.createdAt ?? new Date(0)).getTime();
    const bStart = (b.startDate ?? b.createdAt ?? new Date(0)).getTime();
    return aStart - bStart;
  });

  const activeSubs = sorted.filter((s) => s.isActive === 1);
  if (activeSubs.length === 0) return sorted[sorted.length - 1] ?? null;

  let earliestStart: Date | null = null;
  let accumulatedEnd: Date | null = null;
  let maxUserLimit = 5;
  let maxBranchLimit: number | null = null;
  let totalAmount = 0;
  const banks: string[] = [];
  const transactionIds: string[] = [];
  let totalMonths = 0;
  let totalYears = 0;
  let totalDaysCount = 0;

  for (const sub of activeSubs) {
    const subStart = sub.startDate ?? sub.createdAt ?? now;
    const subEnd = getSubscriptionEndDate(sub) ?? calculateEndDateFrom(subStart, sub.term, sub.section);

    if (subEnd.getTime() < now.getTime() && (accumulatedEnd === null || subEnd.getTime() < accumulatedEnd.getTime())) {
      continue;
    }

    if (earliestStart === null || accumulatedEnd === null) {
      earliestStart = subStart;
      accumulatedEnd = subEnd;
    } else if (subStart.getTime() <= accumulatedEnd.getTime()) {
      accumulatedEnd = calculateEndDateFrom(accumulatedEnd, sub.term, sub.section);
    } else if (accumulatedEnd.getTime() > now.getTime()) {
      accumulatedEnd = calculateEndDateFrom(accumulatedEnd, sub.term, sub.section);
    } else {
      earliestStart = subStart;
      accumulatedEnd = subEnd;
    }

    if (sub.userLimit > maxUserLimit) maxUserLimit = sub.userLimit;
    if (sub.branchLimit !== undefined && sub.branchLimit !== null) {
      maxBranchLimit = maxBranchLimit === null ? sub.branchLimit : Math.max(maxBranchLimit, sub.branchLimit);
    }
    totalAmount += sub.amount;
    if (sub.bank && !banks.includes(sub.bank)) banks.push(sub.bank);
    if (sub.transactionId) transactionIds.push(sub.transactionId);

    const sec = sub.section.trim().toLowerCase();
    const termInt = parseInt(sub.term, 10) || 1;
    if (sec === "year" || sec === "years" || sec === "annual") totalYears += termInt;
    else if (sec === "month" || sec === "months") totalMonths += termInt;
    else if (sec === "day" || sec === "days") totalDaysCount += termInt;
  }

  if (!earliestStart || !accumulatedEnd) {
    return activeSubs[activeSubs.length - 1] ?? null;
  }

  let displaySection = "month";
  let displayTerm = "1";
  if (totalYears > 0 && totalMonths === 0 && totalDaysCount === 0) {
    displaySection = "year";
    displayTerm = String(totalYears);
  } else if (totalYears === 0 && totalMonths > 0 && totalDaysCount === 0) {
    displaySection = "month";
    displayTerm = String(totalMonths);
  } else {
    const allMonths = totalYears * 12 + totalMonths;
    displaySection = "month";
    displayTerm = String(allMonths > 0 ? allMonths : 1);
  }

  return {
    id: activeSubs.map((s) => s.id).filter(Boolean).join(","),
    amount: totalAmount,
    bank: banks.join(", "),
    companyId: companyId || activeSubs[0].companyId,
    createdAt: earliestStart,
    isActive: 1,
    section: displaySection,
    startDate: earliestStart,
    term: displayTerm,
    transactionId: transactionIds.join(", "),
    userLimit: maxUserLimit,
    branchLimit: maxBranchLimit,
    updatedAt: now,
    customEndDate: accumulatedEnd,
  };
}

export function resolveEffectiveBranchLimit(
  sub: Subscription | null,
  plans: SubscriptionPlan[],
): number {
  if (sub?.branchLimit && sub.branchLimit > 0) return sub.branchLimit;
  const userLimit = sub?.userLimit ?? 5;
  const matching = plans
    .filter((p) => p.userLimit <= userLimit && p.branchLimit && p.branchLimit > 0)
    .sort((a, b) => b.userLimit - a.userLimit);
  return matching[0]?.branchLimit ?? 1;
}
