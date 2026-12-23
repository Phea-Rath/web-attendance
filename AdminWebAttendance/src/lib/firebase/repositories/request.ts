import {
  Timestamp,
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
import { ApiRejectedError, callFunction } from "@/lib/api/client";
import {
  type LeaveDetail,
  type RequestItem,
  type TimeRangeDetail,
  leaveDetailFromMap,
  requestFromMap,
  timeRangeDetailFromMap,
} from "@/types/models";
import { chunkedWhereIn } from "@/lib/firebase/repositories/helpers";
import type { AppLanguage } from "@/providers/I18nProvider";

export type NormalizedRequestType = "leave" | "over_time" | "out_of_office";

export function normalizeRequestType(raw?: string | null): NormalizedRequestType {
  const token = (raw ?? "").trim().toLowerCase().replace(/[\s_-]/g, "");
  if (token === "overtime" || token === "ot") return "over_time";
  if (token === "outofoffice" || token === "ooo") return "out_of_office";
  return "leave";
}

export type RequestTypeCounts = Record<NormalizedRequestType, number>;

export function countRequestTypes(types: Iterable<string | null | undefined>): RequestTypeCounts {
  const counts: RequestTypeCounts = { leave: 0, over_time: 0, out_of_office: 0 };
  for (const type of types) counts[normalizeRequestType(type)] += 1;
  return counts;
}

/** Reads a ?type= link parameter; anything unknown means "all types". */
export function parseRequestTypeParam(value: string | null): NormalizedRequestType | "" {
  return value === "leave" || value === "over_time" || value === "out_of_office" ? value : "";
}

export function formatRequestTypeLabel(raw?: string | null): string {
  const norm = normalizeRequestType(raw);
  if (norm === "over_time") return "Overtime";
  if (norm === "out_of_office") return "Out of Office";
  return "Leave";
}

export async function fetchRequestsForEmployees(
  employeeIds: string[],
): Promise<RequestItem[]> {
  const list = await chunkedWhereIn(
    collection(db, "requests"),
    "employee_in_company_id",
    employeeIds,
    requestFromMap,
  );
  return list.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function fetchRequestById(id: string): Promise<RequestItem | null> {
  const snap = await getDoc(doc(db, "requests", id));
  if (!snap.exists()) return null;
  return requestFromMap(snap.data() as Record<string, unknown>, snap.id);
}

export async function fetchLeaveDetailsForRequest(requestId: string): Promise<LeaveDetail[]> {
  const snap = await getDocs(
    query(collection(db, "leaves"), where("request_id", "==", requestId)),
  );
  return snap.docs.map((d) => leaveDetailFromMap(d.data() as Record<string, unknown>, d.id));
}

export async function fetchTimeRangeDetailsForRequest(
  requestId: string,
): Promise<TimeRangeDetail[]> {
  const [otSnap, oooSnap] = await Promise.all([
    getDocs(query(collection(db, "over_times"), where("request_id", "==", requestId))),
    getDocs(query(collection(db, "out_of_office"), where("request_id", "==", requestId))),
  ]);
  return [
    ...otSnap.docs.map((d) =>
      timeRangeDetailFromMap(d.data() as Record<string, unknown>, d.id, "over_times"),
    ),
    ...oooSnap.docs.map((d) =>
      timeRangeDetailFromMap(d.data() as Record<string, unknown>, d.id, "out_of_office"),
    ),
  ];
}

export async function fetchLeaveDetailsForRequests(
  requestIds: string[],
): Promise<LeaveDetail[]> {
  return chunkedWhereIn(
    collection(db, "leaves"),
    "request_id",
    requestIds,
    leaveDetailFromMap,
  );
}

export async function fetchTimeRangeDetailsForRequests(
  requestIds: string[],
): Promise<TimeRangeDetail[]> {
  const [otList, oooList] = await Promise.all([
    chunkedWhereIn(collection(db, "over_times"), "request_id", requestIds, (d, id) =>
      timeRangeDetailFromMap(d, id, "over_times"),
    ),
    chunkedWhereIn(collection(db, "out_of_office"), "request_id", requestIds, (d, id) =>
      timeRangeDetailFromMap(d, id, "out_of_office"),
    ),
  ]);
  return [...otList, ...oooList];
}

export async function markRequestSeen(requestId: string): Promise<void> {
  await updateDoc(doc(db, "requests", requestId), { seen: true }).catch(() => {});
}

export async function updateRequestStatusCF(params: {
  requestId: string;
  status: "approved" | "rejected";
  adminReason?: string;
  companyId?: string;
  lang?: AppLanguage;
}): Promise<Record<string, unknown>> {
  try {
    return await callFunction("statusRequest", {
      body: {
        requestId: params.requestId,
        status: params.status,
        adminReason: params.adminReason ?? "",
      },
      lang: params.lang,
    });
  } catch (err) {
    if (err instanceof ApiRejectedError && err.statusCode < 500) {
      throw err;
    }

    const now = Timestamp.now();
    const reqRef = doc(db, "requests", params.requestId);
    const reqSnap = await getDoc(reqRef);
    const reqData = reqSnap.exists() ? (reqSnap.data() as Record<string, unknown>) : {};
    const eicId = reqData.employee_in_company_id as string | undefined;

    let resolvedCompanyId =
      params.companyId ?? (reqData.company_id as string | undefined);
    if (!resolvedCompanyId && eicId) {
      const eicSnap = await getDoc(doc(db, "employee_in_company", eicId));
      if (eicSnap.exists()) {
        resolvedCompanyId = (eicSnap.data() as Record<string, unknown>).company_id as
          | string
          | undefined;
      }
    }

    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: params.status,
      admin_reason: params.adminReason ?? "",
      seen: true,
      updated_at: now,
    });

    if (resolvedCompanyId) {
      const typeLabel = formatRequestTypeLabel(reqData.type as string | undefined);
      batch.set(doc(collection(db, "notifications")), {
        company_id: resolvedCompanyId,
        employee_in_company_id: eicId ?? null,
        target_role: "employee",
        title: `${typeLabel} Request ${params.status === "approved" ? "Approved" : "Rejected"}`,
        body:
          params.adminReason?.trim() ||
          `Your ${typeLabel.toLowerCase()} request was ${params.status}.`,
        type: `request_${params.status}`,
        request_id: params.requestId,
        seen: false,
        created_at: now,
      });
    }

    await batch.commit();
    return { success: true, fallback: true };
  }
}

export async function saveEditedRequest(params: {
  requestId: string;
  type: string;
  employeeReason: string;
  adminReason: string;
  startDate: Date | null;
  endDate: Date | null;
  leaveDetails?: Array<{
    id?: string;
    dayName: string;
    leaveType: string;
    shiftIds: string[];
  }>;
  timeRangeDetails?: Array<{
    id?: string;
    dayName: string;
    startTime: string;
    endTime: string;
    sourceCollection?: "over_times" | "out_of_office";
  }>;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, "requests", params.requestId), {
    type: params.type,
    employee_reason: params.employeeReason,
    admin_reason: params.adminReason,
    start_date: params.startDate ? Timestamp.fromDate(params.startDate) : null,
    end_date: params.endDate ? Timestamp.fromDate(params.endDate) : null,
    updated_at: Timestamp.now(),
  });

  if (params.leaveDetails) {
    for (const item of params.leaveDetails) {
      if (item.id) {
        batch.update(doc(db, "leaves", item.id), {
          day_name: item.dayName,
          leave_type: item.leaveType,
          shift_ids: item.shiftIds,
          updated_at: Timestamp.now(),
        });
      }
    }
  }

  if (params.timeRangeDetails) {
    const defaultCol = params.type.toLowerCase().includes("out")
      ? "out_of_office"
      : "over_times";
    for (const item of params.timeRangeDetails) {
      if (item.id) {
        batch.update(doc(db, item.sourceCollection ?? defaultCol, item.id), {
          day_name: item.dayName,
          start_time: item.startTime,
          end_time: item.endTime,
          updated_at: Timestamp.now(),
        });
      }
    }
  }

  await batch.commit();
}

export async function deleteRequestRecord(requestId: string): Promise<void> {
  await deleteDoc(doc(db, "requests", requestId));
}
