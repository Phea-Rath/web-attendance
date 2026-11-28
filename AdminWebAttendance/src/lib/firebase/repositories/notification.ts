import {
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { type NotificationItem, notificationFromMap } from "@/types/models";

const SEEN_KEY = "chomnenh_notif_seen";
const HIDDEN_KEY = "chomnenh_notif_hidden";
export const NOTIFICATIONS_UPDATED_EVENT = "chomnenh-notifications-updated";

function readIdSet(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function readNotificationSeenSet(): Set<string> {
  return readIdSet(SEEN_KEY);
}

export function readNotificationHiddenSet(): Set<string> {
  return readIdSet(HIDDEN_KEY);
}

function writeIdSet(key: string, ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(ids).slice(-300)));
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchNotificationsByCompany(
  companyId: string,
): Promise<NotificationItem[]> {
  const snap = await getDocs(
    query(collection(db, "notifications"), where("company_id", "==", companyId)),
  );
  const localSeen = readIdSet(SEEN_KEY);
  const localHidden = readIdSet(HIDDEN_KEY);

  return snap.docs
    .map((d) => notificationFromMap(d.data() as Record<string, unknown>, d.id))
    .filter((n) => !n.targetRole || n.targetRole === "admin" || n.targetRole === "all")
    .filter((n) => !localHidden.has(n.id))
    .map((n) => (localSeen.has(n.id) ? { ...n, seen: true } : n))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function markNotificationSeen(id: string): Promise<void> {
  const seen = readIdSet(SEEN_KEY);
  seen.add(id);
  writeIdSet(SEEN_KEY, seen);
}

export async function markAllNotificationsSeen(items: NotificationItem[]): Promise<void> {
  const seen = readIdSet(SEEN_KEY);
  items.forEach((n) => seen.add(n.id));
  writeIdSet(SEEN_KEY, seen);
}

export async function deleteNotificationById(id: string): Promise<void> {
  const hidden = readIdSet(HIDDEN_KEY);
  hidden.add(id);
  writeIdSet(HIDDEN_KEY, hidden);
}

export async function clearNotifications(items: NotificationItem[]): Promise<void> {
  const hidden = readIdSet(HIDDEN_KEY);
  items.forEach((n) => hidden.add(n.id));
  writeIdSet(HIDDEN_KEY, hidden);
}
