import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { callFunction } from "@/lib/api/client";
import { type Branch, branchFromMap } from "@/types/models";
import type { AppLanguage } from "@/providers/I18nProvider";

export async function fetchBranchesForCompany(companyId: string): Promise<Branch[]> {
  const snap = await getDocs(
    query(collection(db, "branches"), where("company_id", "==", companyId)),
  );
  return snap.docs
    .map((d) => branchFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
}

export interface BranchFormPayload {
  companyId: string;
  branchId?: string;
  name: string;
  address?: string;
  /** Photo URL; "" removes it, undefined leaves it as it is. */
  imageUrl?: string;
  lat?: number | null;
  lng?: number | null;
  distance?: number | null;
  lang?: AppLanguage;
}

export async function createBranchCF(payload: BranchFormPayload): Promise<Record<string, unknown>> {
  return callFunction("branch", {
    body: {
      action: "create",
      companyId: payload.companyId,
      name: payload.name.trim(),
      address: payload.address?.trim() ?? "",
      ...(payload.imageUrl !== undefined ? { imageUrl: payload.imageUrl } : {}),
      lat: payload.lat ?? null,
      lng: payload.lng ?? null,
      distance: payload.distance ?? 100,
    },
    lang: payload.lang,
  });
}

export async function updateBranchCF(payload: BranchFormPayload): Promise<Record<string, unknown>> {
  return callFunction("branch", {
    body: {
      action: "update",
      companyId: payload.companyId,
      branchId: payload.branchId,
      name: payload.name.trim(),
      address: payload.address?.trim() ?? "",
      ...(payload.imageUrl !== undefined ? { imageUrl: payload.imageUrl } : {}),
      lat: payload.lat ?? null,
      lng: payload.lng ?? null,
      distance: payload.distance ?? 100,
    },
    lang: payload.lang,
  });
}

export async function setBranchActiveCF(
  companyId: string,
  branchId: string,
  isActive: boolean,
  lang: AppLanguage = "en",
): Promise<Record<string, unknown>> {
  return callFunction("branch", {
    body: {
      action: "setActive",
      companyId,
      branchId,
      isActive,
    },
    lang,
  });
}

export async function setBranchMembersCF(
  companyId: string,
  branchId: string,
  employeeInCompanyIds: string[],
  lang: AppLanguage = "en",
): Promise<Record<string, unknown>> {
  return callFunction("branch", {
    body: {
      action: "setMembers",
      companyId,
      branchId,
      employeeInCompanyIds,
    },
    lang,
  });
}

export async function fetchBranchMemberIds(
  companyId: string,
  branchId: string,
): Promise<string[]> {
  const snap = await getDocs(
    query(
      collection(db, "branch_members"),
      where("company_id", "==", companyId),
      where("branch_id", "==", branchId),
    ),
  );
  return snap.docs
    .map((d) => String(d.data().employee_in_company_id ?? ""))
    .filter(Boolean);
}

export async function fetchAllCompanyBranchMembers(
  companyId: string,
): Promise<Record<string, string[]>> {
  const snap = await getDocs(
    query(collection(db, "branch_members"), where("company_id", "==", companyId)),
  );
  const byBranch: Record<string, string[]> = {};
  snap.docs.forEach((d) => {
    const data = d.data();
    const bId = String(data.branch_id ?? "");
    const eicId = String(data.employee_in_company_id ?? "");
    if (!bId || !eicId) return;
    if (!byBranch[bId]) byBranch[bId] = [];
    byBranch[bId].push(eicId);
  });
  return byBranch;
}
