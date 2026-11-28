import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import {
  type Department,
  type Holiday,
  type LeaveType,
  type Position,
  departmentFromMap,
  holidayFromMap,
  leaveTypeFromMap,
  positionFromMap,
} from "@/types/models";
import { fetchCompanyEmployees } from "@/lib/firebase/repositories/employee";

export async function fetchDepartments(): Promise<Department[]> {
  const snap = await getDocs(collection(db, "departments"));
  return snap.docs
    .map((d) => departmentFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function createDepartment(
  uid: string,
  data: { name: string; description?: string; status?: string },
): Promise<string> {
  const now = Timestamp.now();
  const res = await addDoc(collection(db, "departments"), {
    name: data.name.trim(),
    description: data.description?.trim() ?? "",
    status: data.status ?? "active",
    created_by: uid,
    created_at: now,
    updated_at: now,
  });
  return res.id;
}

export async function updateDepartment(
  id: string,
  data: { name: string; description?: string; status?: string },
): Promise<void> {
  await updateDoc(doc(db, "departments", id), {
    name: data.name.trim(),
    description: data.description?.trim() ?? "",
    status: data.status ?? "active",
    updated_at: Timestamp.now(),
  });
}

export async function deleteDepartment(id: string): Promise<void> {
  await deleteDoc(doc(db, "departments", id));
}

export async function fetchPositions(): Promise<Position[]> {
  const snap = await getDocs(collection(db, "positions"));
  return snap.docs
    .map((d) => positionFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function createPosition(
  uid: string,
  data: { name: string; description?: string; status?: string },
): Promise<string> {
  const now = Timestamp.now();
  const res = await addDoc(collection(db, "positions"), {
    name: data.name.trim(),
    description: data.description?.trim() ?? "",
    status: data.status ?? "active",
    created_by: uid,
    created_at: now,
    updated_at: now,
  });
  return res.id;
}

export async function updatePosition(
  id: string,
  data: { name: string; description?: string; status?: string },
): Promise<void> {
  await updateDoc(doc(db, "positions", id), {
    name: data.name.trim(),
    description: data.description?.trim() ?? "",
    status: data.status ?? "active",
    updated_at: Timestamp.now(),
  });
}

export async function deletePosition(id: string): Promise<void> {
  await deleteDoc(doc(db, "positions", id));
}

export async function fetchLeaveTypes(companyId: string): Promise<LeaveType[]> {
  const snap = await getDocs(
    query(collection(db, "leave_types"), where("company_id", "==", companyId)),
  );
  return snap.docs
    .map((d) => leaveTypeFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
}

export async function createLeaveType(
  companyId: string,
  data: { name: string; limitDay?: number | null; description?: string },
): Promise<string> {
  const now = Timestamp.now();
  const res = await addDoc(collection(db, "leave_types"), {
    company_id: companyId,
    name: data.name.trim(),
    limit_day: data.limitDay ?? null,
    description: data.description?.trim() ?? "",
    created_at: now,
    updated_at: now,
  });
  return res.id;
}

export async function updateLeaveType(
  id: string,
  data: { name: string; limitDay?: number | null; description?: string },
): Promise<void> {
  await updateDoc(doc(db, "leave_types", id), {
    name: data.name.trim(),
    limit_day: data.limitDay ?? null,
    description: data.description?.trim() ?? "",
    updated_at: Timestamp.now(),
  });
}

export async function deleteLeaveType(id: string): Promise<void> {
  await deleteDoc(doc(db, "leave_types", id));
}

export async function fetchHolidays(companyId: string): Promise<Holiday[]> {
  const snap = await getDocs(
    query(collection(db, "holidays"), where("company_id", "==", companyId)),
  );
  return snap.docs
    .map((d) => holidayFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (a.startDate?.getTime() ?? 0) - (b.startDate?.getTime() ?? 0));
}

export async function createHoliday(
  companyId: string,
  uid: string,
  data: {
    holidayName: string;
    startDate: Date;
    endDate: Date;
    description?: string;
    type: string;
    color?: string;
  },
): Promise<string> {
  const now = Timestamp.now();
  const res = await addDoc(collection(db, "holidays"), {
    company_id: companyId,
    created_by: uid,
    holiday_name: data.holidayName.trim(),
    start_date: Timestamp.fromDate(data.startDate),
    end_date: Timestamp.fromDate(data.endDate),
    description: data.description?.trim() ?? "",
    type: data.type,
    color: data.color ?? "#FF3B30",
    created_at: now,
    updated_at: now,
  });

  const employees = await fetchCompanyEmployees(companyId, false);
  if (employees.length > 0) {
    const batch = writeBatch(db);
    const notifTitle =
      data.type === "holiday"
        ? `Holiday: ${data.holidayName.trim()}`
        : data.type === "birthday"
          ? `Birthday: ${data.holidayName.trim()}`
          : `Event: ${data.holidayName.trim()}`;
    const notifBody =
      data.description?.trim() ||
      (data.type === "holiday"
        ? "Public holiday scheduled by HR."
        : data.type === "birthday"
          ? "Company birthday celebration."
          : "Company event scheduled by HR.");

    employees.slice(0, 450).forEach((emp) => {
      const ref = doc(collection(db, "notifications"));
      batch.set(ref, {
        company_id: companyId,
        employee_in_company_id: emp.id,
        user_id: emp.userId,
        target_role: "employee",
        title: notifTitle,
        body: notifBody,
        type: data.type,
        holiday_id: res.id,
        seen: false,
        created_at: now,
      });
    });
    await batch.commit().catch(() => {});
  }

  return res.id;
}

export async function updateHoliday(
  id: string,
  data: {
    holidayName: string;
    startDate: Date;
    endDate: Date;
    description?: string;
    type: string;
    color?: string;
  },
): Promise<void> {
  await updateDoc(doc(db, "holidays", id), {
    holiday_name: data.holidayName.trim(),
    start_date: Timestamp.fromDate(data.startDate),
    end_date: Timestamp.fromDate(data.endDate),
    description: data.description?.trim() ?? "",
    type: data.type,
    color: data.color ?? "#FF3B30",
    updated_at: Timestamp.now(),
  });
}

export async function deleteHoliday(id: string): Promise<void> {
  await deleteDoc(doc(db, "holidays", id));
}
