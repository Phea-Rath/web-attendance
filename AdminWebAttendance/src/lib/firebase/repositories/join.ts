import {
  Timestamp,
  addDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { type JoinRequest, joinRequestFromMap } from "@/types/models";
import { fetchBranchMemberIds, setBranchMembersCF } from "@/lib/firebase/repositories/branch";
import {
  fetchCompanyEmployees,
  findRemovedEmployee,
} from "@/lib/firebase/repositories/employee";

export async function fetchJoinRequests(companyId: string): Promise<JoinRequest[]> {
  const snap = await getDocs(
    query(collection(db, "join"), where("company_id", "==", companyId)),
  );
  return snap.docs
    .map((d) => joinRequestFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function markJoinRequestSeen(joinId: string): Promise<void> {
  await updateDoc(doc(db, "join", joinId), { seen: true }).catch(() => {});
}

export async function approveJoinRequest(params: {
  join: JoinRequest;
  userLimit: number;
  departmentId?: string | null;
  positionId?: string | null;
  staffId?: string | null;
}): Promise<{ reactivated: boolean; employeeId: string }> {
  const { join, userLimit } = params;
  if (!join.companyId || !join.userId) {
    throw new Error("Missing company or user on join request.");
  }

  const currentEmployees = await fetchCompanyEmployees(join.companyId, false);
  const alreadyExists = currentEmployees.find((e) => e.userId === join.userId);

  if (alreadyExists) {
    throw new Error("This user is already an active employee in this company.");
  }

  if (currentEmployees.length >= userLimit) {
    throw new Error(`LIMIT_REACHED:${currentEmployees.length}/${userLimit}`);
  }

  const now = Timestamp.now();
  let employeeId = "";
  let reactivated = false;

  const removed = await findRemovedEmployee(join.companyId, join.userId);
  if (removed) {
    await updateDoc(doc(db, "employee_in_company", removed.id), {
      is_deleted: false,
      is_active: true,
      blocked_by_limit: deleteField(),
      blocked_at: deleteField(),
      end_work_date: null,
      department_id: params.departmentId || removed.departmentId || null,
      position_id: params.positionId || removed.positionId || null,
      staff_id: params.staffId || removed.staffId || null,
      updated_at: now,
    });
    employeeId = removed.id;
    reactivated = true;
  } else {
    const added = await addDoc(collection(db, "employee_in_company"), {
      company_id: join.companyId,
      user_id: join.userId,
      staff_id: params.staffId ?? null,
      department_id: params.departmentId ?? null,
      position_id: params.positionId ?? null,
      is_active: true,
      is_deleted: false,
      start_work_date: now,
      created_at: now,
      updated_at: now,
    });
    employeeId = added.id;
  }

  // Joined through a branch QR code: add them to that branch too. Best
  // effort: the employee record exists, so the owner can add it by hand.
  if (join.branchId) {
    try {
      const members = await fetchBranchMemberIds(join.companyId, join.branchId);
      if (!members.includes(employeeId)) {
        await setBranchMembersCF(join.companyId, join.branchId, [...members, employeeId]);
      }
    } catch (err) {
      console.warn("Adding the new employee to the join branch failed:", err);
    }
  }

  await updateDoc(doc(db, "join", join.id), {
    status: "approved",
    approved_at: now,
    updated_at: now,
    seen: true,
  });

  // Notify employee
  await addDoc(collection(db, "notifications"), {
    company_id: join.companyId,
    employee_in_company_id: employeeId,
    target_role: "employee",
    title: "Join Request Approved",
    body: "Your request to join the company has been approved.",
    type: "join_approved",
    seen: false,
    created_at: now,
  }).catch(() => {});

  return { reactivated, employeeId };
}

export async function rejectJoinRequest(join: JoinRequest): Promise<void> {
  const now = Timestamp.now();
  await updateDoc(doc(db, "join", join.id), {
    status: "rejected",
    updated_at: now,
    seen: true,
  });
}
