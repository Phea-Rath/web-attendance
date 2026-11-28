import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { callFunction } from "@/lib/api/client";
import {
  type Group,
  type GroupAttendance,
  type GroupDetail,
  type GroupOnlyDay,
  type GroupQrConfig,
  groupAttendanceFromMap,
  groupDetailFromMap,
  groupFromMap,
  groupOnlyDayFromMap,
  groupQrFromMap,
} from "@/types/models";
import { normalizeStoredTime } from "@/lib/utils/time";
import type { AppLanguage } from "@/providers/I18nProvider";

export async function fetchGroupsByCompany(companyId: string): Promise<Group[]> {
  const snap = await getDocs(
    query(collection(db, "groups"), where("company_id", "==", companyId)),
  );
  return snap.docs
    .map((d) => groupFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function fetchGroupById(groupId: string): Promise<Group | null> {
  const snap = await getDoc(doc(db, "groups", groupId));
  if (!snap.exists()) return null;
  return groupFromMap(snap.data() as Record<string, unknown>, snap.id);
}

export async function fetchGroupDetails(groupId: string): Promise<GroupDetail[]> {
  const snap = await getDocs(
    query(collection(db, "group_details"), where("group_id", "==", groupId)),
  );
  return snap.docs.map((d) =>
    groupDetailFromMap(d.data() as Record<string, unknown>, d.id),
  );
}

export async function fetchGroupOnlyDays(groupId: string): Promise<GroupOnlyDay[]> {
  const snap = await getDocs(
    query(collection(db, "group_only_days"), where("group_id", "==", groupId)),
  );
  return snap.docs.map((d) =>
    groupOnlyDayFromMap(d.data() as Record<string, unknown>, d.id),
  );
}

export interface SaveGroupCFInput {
  id?: string;
  companyId: string;
  name: string;
  description?: string;
  address?: string;
  type: "overTime" | "outOfOffice" | "meeting";
  status: "active" | "inactive" | "expired";
  isPublish: boolean;
  action?: string;
  notificationTitle?: string;
  startDate?: Date | null;
  endDate?: Date | null;
  publishExpired?: Date | null;
  selectedUsers: Array<{
    employeeInCompanyId: string;
    userId: string;
    isAllowReject: boolean;
    status?: "pending" | "approved" | "rejected";
  }>;
  selectedDays: Array<{
    dayName: string;
    startTime: string;
    endTime: string;
  }>;
  lang?: AppLanguage;
}

export async function saveGroupCF(
  input: SaveGroupCFInput,
): Promise<{ groupId?: string; id?: string }> {
  return callFunction("createGroup", {
    body: {
      id: input.id,
      companyId: input.companyId,
      name: input.name.trim(),
      description: input.description?.trim() ?? "",
      address: input.address?.trim() ?? "",
      type: input.type,
      status: input.status,
      isPublish: input.isPublish,
      action: input.action ?? (input.id ? "update" : "create"),
      notificationTitle: input.notificationTitle ?? input.name.trim(),
      startDate: input.startDate ? input.startDate.toISOString() : null,
      endDate: input.endDate ? input.endDate.toISOString() : null,
      publishExpired: input.publishExpired ? input.publishExpired.toISOString() : null,
      selectedUsers: input.selectedUsers.map((u) => ({
        employee_in_company_id: u.employeeInCompanyId,
        employeeInCompanyId: u.employeeInCompanyId,
        user_id: u.userId,
        userId: u.userId,
        is_allow_reject: u.isAllowReject,
        isAllowReject: u.isAllowReject,
        status: u.status ?? (u.isAllowReject ? "pending" : "approved"),
      })),
      selectedDays: input.selectedDays.map((d) => ({
        day_name: d.dayName,
        dayName: d.dayName,
        start_time: normalizeStoredTime(d.startTime) ?? d.startTime,
        startTime: normalizeStoredTime(d.startTime) ?? d.startTime,
        end_time: normalizeStoredTime(d.endTime) ?? d.endTime,
        endTime: normalizeStoredTime(d.endTime) ?? d.endTime,
      })),
    },
    lang: input.lang,
  });
}

export async function deleteGroup(groupId: string): Promise<void> {
  const [details, days, qrs] = await Promise.all([
    getDocs(query(collection(db, "group_details"), where("group_id", "==", groupId))),
    getDocs(query(collection(db, "group_only_days"), where("group_id", "==", groupId))),
    getDocs(query(collection(db, "group_qrs"), where("group_id", "==", groupId))),
  ]);
  const batch = writeBatch(db);
  details.docs.forEach((d) => batch.delete(d.ref));
  days.docs.forEach((d) => batch.delete(d.ref));
  qrs.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, "groups", groupId));
  await batch.commit();
}

export async function fetchGroupQrConfig(groupId: string): Promise<GroupQrConfig | null> {
  const snap = await getDocs(
    query(collection(db, "group_qrs"), where("group_id", "==", groupId)),
  );
  if (snap.empty) return null;
  const first = snap.docs[0];
  return groupQrFromMap(first.data() as Record<string, unknown>, first.id);
}

export async function saveGroupQrConfig(params: {
  id?: string;
  groupId: string;
  isLateReason: boolean;
  isEarlyOutReason: boolean;
  isRate: boolean;
  createdBy: string;
}): Promise<string> {
  if (params.id) {
    await updateDoc(doc(db, "group_qrs", params.id), {
      is_late_reason: params.isLateReason,
      is_early_out_reason: params.isEarlyOutReason,
      is_rate: params.isRate,
    });
    return params.id;
  }
  const created = await addDoc(collection(db, "group_qrs"), {
    group_id: params.groupId,
    is_late_reason: params.isLateReason,
    is_early_out_reason: params.isEarlyOutReason,
    is_rate: params.isRate,
    created_by: params.createdBy,
    created_at: Timestamp.now(),
  });
  return created.id;
}

export async function fetchGroupAttendances(
  companyId: string,
  groupId: string,
): Promise<GroupAttendance[]> {
  const snap = await getDocs(
    query(
      collection(db, "group_attendances"),
      where("company_id", "==", companyId),
      where("group_id", "==", groupId),
    ),
  );
  return snap.docs
    .map((d) => groupAttendanceFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function fetchGroupAttendanceById(
  attendanceId: string,
): Promise<GroupAttendance | null> {
  const snap = await getDoc(doc(db, "group_attendances", attendanceId));
  if (!snap.exists()) return null;
  return groupAttendanceFromMap(snap.data() as Record<string, unknown>, snap.id);
}

export async function recordAdminGroupCheckInOut(params: {
  companyId: string;
  groupId: string;
  employeeUserId: string;
  action: "in" | "out" | "full";
  statusIn?: string;
  statusOut?: string;
  status?: string;
  reasonIn?: string;
  reasonOut?: string;
  reason?: string;
  timeIn?: Date;
  timeOut?: Date;
  ratingStar?: number | null;
  existingAttendanceId?: string;
}): Promise<void> {
  const now = Timestamp.now();
  const resolvedIn = params.timeIn ? Timestamp.fromDate(params.timeIn) : now;
  const resolvedOut = params.timeOut ? Timestamp.fromDate(params.timeOut) : now;
  const sIn = params.statusIn ?? params.status ?? "Present";
  const sOut = params.statusOut ?? params.status ?? "Present";
  const rIn = (params.reasonIn ?? params.reason)?.trim() || null;
  const rOut = (params.reasonOut ?? params.reason)?.trim() || null;

  if (params.action === "full") {
    if (params.existingAttendanceId) {
      await updateDoc(doc(db, "group_attendances", params.existingAttendanceId), {
        status_in: sIn,
        time_in: resolvedIn,
        reason_in: rIn,
        status_out: sOut,
        time_out: resolvedOut,
        reason_out: rOut,
        rating_star: params.ratingStar ?? null,
        updated_at: now,
      });
    } else {
      await addDoc(collection(db, "group_attendances"), {
        group_id: params.groupId,
        company_id: params.companyId,
        user_id: params.employeeUserId,
        created_by: params.employeeUserId,
        status_in: sIn,
        time_in: resolvedIn,
        reason_in: rIn,
        status_out: sOut,
        time_out: resolvedOut,
        reason_out: rOut,
        rating_star: params.ratingStar ?? null,
        created_at: resolvedIn,
        updated_at: now,
      });
    }
    return;
  }

  if (params.action === "in" && !params.existingAttendanceId) {
    await addDoc(collection(db, "group_attendances"), {
      group_id: params.groupId,
      company_id: params.companyId,
      user_id: params.employeeUserId,
      created_by: params.employeeUserId,
      status_in: sIn,
      time_in: resolvedIn,
      reason_in: rIn,
      rating_star: params.ratingStar ?? null,
      created_at: resolvedIn,
      updated_at: now,
    });
  } else if (params.existingAttendanceId) {
    const updates: Record<string, unknown> =
      params.action === "in"
        ? {
            status_in: sIn,
            time_in: resolvedIn,
            reason_in: rIn,
            updated_at: now,
          }
        : {
            status_out: sOut,
            time_out: resolvedOut,
            reason_out: rOut,
            updated_at: now,
          };
    if (params.ratingStar !== undefined) {
      updates.rating_star = params.ratingStar;
    }
    await updateDoc(doc(db, "group_attendances", params.existingAttendanceId), updates);
  }
}

export async function updateGroupAttendanceRecord(
  attendanceId: string,
  updates: {
    statusIn?: string | null;
    statusOut?: string | null;
    timeIn?: Date | null;
    timeOut?: Date | null;
    reasonIn?: string | null;
    reasonOut?: string | null;
    ratingStar?: number | null;
  },
): Promise<void> {
  await updateDoc(doc(db, "group_attendances", attendanceId), {
    status_in: updates.statusIn ?? null,
    status_out: updates.statusOut ?? null,
    time_in: updates.timeIn ? Timestamp.fromDate(updates.timeIn) : null,
    time_out: updates.timeOut ? Timestamp.fromDate(updates.timeOut) : null,
    reason_in: updates.reasonIn?.trim() || null,
    reason_out: updates.reasonOut?.trim() || null,
    rating_star: updates.ratingStar ?? null,
    updated_at: Timestamp.now(),
  });
}

export async function deleteGroupAttendance(attendanceId: string): Promise<void> {
  await deleteDoc(doc(db, "group_attendances", attendanceId));
}

export async function toggleGroupPublishOrStatusCF(params: {
  group: Group;
  details: GroupDetail[];
  days: GroupOnlyDay[];
  status?: Group["status"];
  isPublish?: boolean;
  lang?: AppLanguage;
}): Promise<void> {
  const { group, details, days, lang } = params;
  if (!group.companyId) return;
  const nextStatus = params.status ?? group.status;
  const nextPublish = params.isPublish ?? group.isPublish;

  await saveGroupCF({
    id: group.id,
    companyId: group.companyId,
    name: group.name ?? "Group",
    description: group.description ?? "",
    address: group.address ?? "",
    type: group.type,
    status: nextStatus,
    isPublish: nextPublish,
    action: "update",
    notificationTitle: group.name ?? "Group",
    startDate: group.startDate,
    endDate: group.endDate,
    publishExpired: group.publishExpired,
    selectedUsers: details
      .filter((d) => d.employeeInCompanyId && d.userId)
      .map((d) => ({
        employeeInCompanyId: d.employeeInCompanyId!,
        userId: d.userId!,
        isAllowReject: d.isAllowReject,
        status: d.status,
      })),
    selectedDays: days.map((d) => ({
      dayName: d.dayName ?? "Monday",
      startTime: d.startTime ?? "08:00 AM",
      endTime: d.endTime ?? "05:00 PM",
    })),
    lang,
  });

  if (nextPublish && !group.isPublish) {
    const now = Timestamp.now();
    const batch = writeBatch(db);
    details.forEach((d) => {
      if (!d.employeeInCompanyId) return;
      batch.set(doc(collection(db, "notifications")), {
        company_id: group.companyId,
        employee_in_company_id: d.employeeInCompanyId,
        target_role: "employee",
        title: `New Group Invitation: ${group.name ?? "Group"}`,
        body: group.description?.trim() || "You have been assigned to a new group event.",
        type: "group_published",
        group_id: group.id,
        seen: false,
        created_at: now,
      });
    });
    await batch.commit().catch(() => {});
  }
}
