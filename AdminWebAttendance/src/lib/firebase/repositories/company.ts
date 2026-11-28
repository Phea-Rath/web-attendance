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
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { type Company, companyFromMap } from "@/types/models";

export async function fetchCompaniesByOwner(uid: string): Promise<Company[]> {
  const snap = await getDocs(query(collection(db, "companies"), where("created_by", "==", uid)));
  return snap.docs
    .map((d) => companyFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
}

export interface SaveCompanyInput {
  name: string;
  code?: string;
  email?: string;
  phone?: string;
  address?: string;
  distance?: number | null;
  lat?: number | null;
  lng?: number | null;
  logo?: string | null;
}

export async function createCompany(uid: string, input: SaveCompanyInput): Promise<string> {
  const now = Timestamp.now();
  const code =
    input.code?.trim() ||
    `CHM${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
  const docRef = await addDoc(collection(db, "companies"), {
    name: input.name.trim(),
    code,
    email: input.email?.trim() ?? "",
    phone: input.phone?.trim() ?? "",
    address: input.address?.trim() ?? "",
    distance: input.distance ?? 100,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    logo: input.logo ?? null,
    created_by: uid,
    created_at: now,
    updated_at: now,
    isolation_v1: true,
  });
  return docRef.id;
}

export async function updateCompany(companyId: string, input: SaveCompanyInput): Promise<void> {
  await updateDoc(doc(db, "companies", companyId), {
    name: input.name.trim(),
    code: input.code?.trim() ?? "",
    email: input.email?.trim() ?? "",
    phone: input.phone?.trim() ?? "",
    address: input.address?.trim() ?? "",
    distance: input.distance ?? 100,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    logo: input.logo ?? null,
    updated_at: Timestamp.now(),
  });
}

export async function deleteCompany(companyId: string): Promise<void> {
  await deleteDoc(doc(db, "companies", companyId));
}
