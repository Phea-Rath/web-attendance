import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { ApiRejectedError, callFunction } from "@/lib/api/client";
import {
  type Attendance,
  type AttendanceRequest,
  attendanceFromMap,
  attendanceRequestFromMap,
} from "@/types/models";
import type { AppLanguage } from "@/providers/I18nProvider";

export async function fetchAttendancesByCompany(companyId: string): Promise<Attendance[]> {
  const snap = await getDocs(
    query(collection(db, "attendances"), where("company_id", "==", companyId)),
  );
  return snap.docs
    .map((d) => attendanceFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function fetchAttendancesByCompanyDateRange(
  companyId: string,
  start: Date,
  end: Date,
): Promise<Attendance[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, "attendances"),
        where("company_id", "==", companyId),
        where("time_in", ">=", Timestamp.fromDate(start)),
        where("time_in", "<=", Timestamp.fromDate(end)),
      ),
    );
    return snap.docs
      .map((d) => attendanceFromMap(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch {
    // Fallback when the (company_id, time_in) composite index is missing.
    const snap = await getDocs(
      query(collection(db, "attendances"), where("company_id", "==", companyId)),
    );
    const startMs = start.getTime();
    const endMs = end.getTime();
    return snap.docs
      .map((d) => attendanceFromMap(d.data() as Record<string, unknown>, d.id))
      .filter((a) => {
        const ref = a.timeIn ?? a.createdAt;
        if (!ref) return false;
        const ms = ref.getTime();
        return ms >= startMs && ms <= endMs;
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  }
}

export async function fetchAttendanceById(id: string): Promise<Attendance | null> {
  const snap = await getDoc(doc(db, "attendances", id));
  if (!snap.exists()) return null;
  return attendanceFromMap(snap.data() as Record<string, unknown>, snap.id);
}

export async function fetchAttendancesByIds(
  ids: string[],
): Promise<Record<string, Attendance>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return {};
  const map: Record<string, Attendance> = {};
  await Promise.all(
    unique.map(async (id) => {
      try {
        const snap = await getDoc(doc(db, "attendances", id));
        if (snap.exists()) {
          map[id] = attendanceFromMap(snap.data() as Record<string, unknown>, snap.id);
        }
      } catch {
        // Ignore missing or unreadable attendance records
      }
    }),
  );
  return map;
}

export async function fetchAttendanceRequestsByCompany(
  companyId: string,
): Promise<AttendanceRequest[]> {
  const snap = await getDocs(
    query(collection(db, "attendance_requests"), where("company_id", "==", companyId)),
  );
  return snap.docs
    .map((d) => attendanceRequestFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function processAttendanceRequestCF(params: {
  requestId: string;
  status: "approved" | "rejected";
  attendanceId?: string | null;
  checkType?: string | null;
  feedback?: string;
  lang?: AppLanguage;
}): Promise<Record<string, unknown>> {
  try {
    return await callFunction("attendanceRequest", {
      body: {
        requestId: params.requestId,
        status: params.status,
        attendanceId: params.attendanceId ?? undefined,
        checkType: params.checkType ?? undefined,
        feedback: params.feedback ?? undefined,
      },
      lang: params.lang,
    });
  } catch (err) {
    // Only fall back on 5xx / server outage; keep 4xx validation/auth rejections intact.
    if (err instanceof ApiRejectedError && err.statusCode < 500) {
      throw err;
    }

    const now = Timestamp.now();
    const batch = writeBatch(db);
    const reqRef = doc(db, "attendance_requests", params.requestId);
    const reqSnap = await getDoc(reqRef);
    const reqData = reqSnap.exists() ? (reqSnap.data() as Record<string, unknown>) : {};

    batch.update(reqRef, {
      status: params.status,
      feedback: params.feedback ?? null,
      updated_at: now,
    });

    const attId = params.attendanceId ?? (reqData.attendance_id as string | undefined);
    const checkType = (params.checkType ?? (reqData.check_type as string | undefined) ?? "")
      .trim()
      .toLowerCase();
    const approvedBool = params.status === "approved";

    let companyId = reqData.company_id as string | undefined;
    let eicId = reqData.employee_in_company_id as string | undefined;

    if (attId) {
      const attRef = doc(db, "attendances", attId);
      const attSnap = await getDoc(attRef);
      if (attSnap.exists()) {
        const attData = attSnap.data() as Record<string, unknown>;
        companyId = companyId ?? (attData.company_id as string | undefined);
        eicId = eicId ?? (attData.employee_in_company_id as string | undefined);

        if (checkType === "in") {
          batch.update(attRef, {
            is_approved_in: approvedBool,
            request_status_in: params.status,
            updated_at: now,
          });
        } else if (checkType === "out") {
          batch.update(attRef, {
            is_approved_out: approvedBool,
            request_status_out: params.status,
            updated_at: now,
          });
        } else {
          batch.update(attRef, {
            is_approved: approvedBool,
            request_status: params.status,
            updated_at: now,
          });
        }
      }
    }

    if (companyId) {
      const notifRef = doc(collection(db, "notifications"));
      batch.set(notifRef, {
        company_id: companyId,
        employee_in_company_id: eicId ?? null,
        target_role: "employee",
        title:
          params.status === "approved"
            ? "Attendance Reason Approved"
            : "Attendance Reason Rejected",
        body:
          params.feedback?.trim() ||
          `Your attendance ${checkType || "check"} reason was ${params.status}.`,
        type: `attendance_request_${params.status}`,
        seen: false,
        created_at: now,
      });
    }

    await batch.commit();
    return { success: true, fallback: true };
  }
}
