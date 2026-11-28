import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { callFunction } from "@/lib/api/client";
import { type Employee, type Profile, employeeFromMap, profileFromMap } from "@/types/models";
import { fetchProfilesByUserIds } from "@/lib/firebase/repositories/helpers";

export interface EmployeeWithProfile {
  employee: Employee;
  profile: Profile | null;
}

export interface TopEmployeeScore {
  id: string;
  rateStar: number;
  onTimeCount?: number;
  lateCount?: number;
  absentCount?: number;
  earlyOutCount?: number;
  score?: number;
}

export async function fetchCompanyEmployees(
  companyId: string,
  includeDeleted = false,
): Promise<Employee[]> {
  const snap = await getDocs(
    query(collection(db, "employee_in_company"), where("company_id", "==", companyId)),
  );
  const list = snap.docs.map((d) =>
    employeeFromMap(d.data() as Record<string, unknown>, d.id),
  );
  return includeDeleted ? list : list.filter((e) => !e.isDeleted);
}

export async function fetchEmployeesWithProfiles(
  companyId: string,
): Promise<EmployeeWithProfile[]> {
  const employees = await fetchCompanyEmployees(companyId, false);
  const userIds = employees.map((e) => e.userId ?? "").filter(Boolean);
  const profileMap = await fetchProfilesByUserIds(userIds);
  return employees
    .map((employee) => ({
      employee,
      profile: employee.userId ? profileMap[employee.userId] ?? null : null,
    }))
    .sort((a, b) => {
      const nameA = a.profile?.name ?? a.employee.staffId ?? "";
      const nameB = b.profile?.name ?? b.employee.staffId ?? "";
      return nameA.localeCompare(nameB);
    });
}

export async function fetchEmployeeWithProfileById(
  eicId: string,
): Promise<EmployeeWithProfile | null> {
  const snap = await getDoc(doc(db, "employee_in_company", eicId));
  if (!snap.exists()) return null;
  const employee = employeeFromMap(snap.data() as Record<string, unknown>, snap.id);
  let profile: Profile | null = null;
  if (employee.userId) {
    try {
      const pSnap = await getDoc(doc(db, "profiles", employee.userId));
      if (pSnap.exists()) {
        profile = profileFromMap(pSnap.data() as Record<string, unknown>, pSnap.id);
      }
    } catch {
      // Ignore missing profile
    }
  }
  return { employee, profile };
}

export async function updateEmployeeRecord(
  eicId: string,
  data: {
    staffId?: string | null;
    salary?: number | null;
    departmentId?: string | null;
    positionId?: string | null;
    isActive?: boolean;
    startWorkDate?: Date | null;
    endWorkDate?: Date | null;
  },
): Promise<void> {
  await updateDoc(doc(db, "employee_in_company", eicId), {
    staff_id: data.staffId ?? null,
    salary: data.salary ?? null,
    department_id: data.departmentId ?? null,
    position_id: data.positionId ?? null,
    is_active: data.isActive ?? true,
    start_work_date: data.startWorkDate ? Timestamp.fromDate(data.startWorkDate) : null,
    end_work_date: data.endWorkDate ? Timestamp.fromDate(data.endWorkDate) : null,
    updated_at: Timestamp.now(),
  });
}

export async function softDeleteEmployee(eicId: string): Promise<void> {
  await updateDoc(doc(db, "employee_in_company", eicId), {
    is_deleted: true,
    is_active: false,
    end_work_date: Timestamp.now(),
    updated_at: Timestamp.now(),
  });
}

export async function findRemovedEmployee(
  companyId: string,
  userId: string,
): Promise<Employee | null> {
  const snap = await getDocs(
    query(
      collection(db, "employee_in_company"),
      where("company_id", "==", companyId),
      where("user_id", "==", userId),
    ),
  );
  const docSnap = snap.docs.find((d) => Boolean(d.data().is_deleted));
  return docSnap
    ? employeeFromMap(docSnap.data() as Record<string, unknown>, docSnap.id)
    : null;
}

export async function findRemovedEmployeeId(
  companyId: string,
  userId: string,
): Promise<string | null> {
  const removed = await findRemovedEmployee(companyId, userId);
  return removed?.id ?? null;
}

export type TopEmployeePeriod = "this_month" | "last_month" | "this_year";

export async function fetchTopEmployeesOfMonth(
  companyId: string,
  period: TopEmployeePeriod = "this_month",
): Promise<TopEmployeeScore[]> {
  try {
    const res = await callFunction<{
      success?: boolean;
      allScores?: Array<Record<string, unknown>>;
    }>("getTopEmployeeOfMonth", {
      method: "GET",
      query: { companyId, period },
      // The function only answers the company's owner or employees, so the
      // sign-in token must be sent (without it: 401 and an empty list).
    });
    const list = Array.isArray(res.allScores) ? res.allScores : [];
    return list
      .map((item) => ({
        id: String(item.id ?? item.employeeInCompanyId ?? ""),
        rateStar: Number(item.rateStar ?? item.ratingStar ?? 0),
        onTimeCount: typeof item.onTimeCount === "number" ? item.onTimeCount : undefined,
        lateCount: typeof item.lateCount === "number" ? item.lateCount : undefined,
        absentCount: typeof item.absentCount === "number" ? item.absentCount : undefined,
        earlyOutCount: typeof item.earlyOutCount === "number" ? item.earlyOutCount : undefined,
        score: typeof item.score === "number" ? item.score : undefined,
      }))
      .filter((x) => x.id)
      .sort((a, b) => b.rateStar - a.rateStar);
  } catch (err) {
    console.error("getTopEmployeeOfMonth failed:", err);
    return [];
  }
}
