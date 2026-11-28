import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { ApiRejectedError, callFunction } from "@/lib/api/client";
import { chunkArray, uploadStorageFile } from "@/lib/firebase/repositories/helpers";
import { fetchCompanyEmployees } from "@/lib/firebase/repositories/employee";
import {
  type NewsItem,
  type NewsSeen,
  newsFromMap,
  newsSeenFromMap,
} from "@/types/models";

export async function fetchNewsByCompany(companyId: string): Promise<NewsItem[]> {
  const q = query(collection(db, "news"), where("company_id", "==", companyId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => newsFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => {
      const bt = (b.publicAt ?? b.createdAt)?.getTime() ?? 0;
      const at = (a.publicAt ?? a.createdAt)?.getTime() ?? 0;
      return bt - at;
    });
}

export async function fetchNewsById(newsId: string): Promise<NewsItem | null> {
  const snap = await getDoc(doc(db, "news", newsId));
  if (!snap.exists()) return null;
  return newsFromMap(snap.data() as Record<string, unknown>, snap.id);
}

export async function fetchNewsSeenByNewsId(newsId: string): Promise<NewsSeen[]> {
  const q = query(collection(db, "news_seen"), where("news_id", "==", newsId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => newsSeenFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export async function fetchAllCompanyNewsSeen(
  newsIds: string[],
): Promise<Record<string, NewsSeen[]>> {
  const result: Record<string, NewsSeen[]> = {};
  if (newsIds.length === 0) return result;
  const chunks = chunkArray(Array.from(new Set(newsIds)), 30);
  const snaps = await Promise.all(
    chunks.map((chunk) =>
      getDocs(query(collection(db, "news_seen"), where("news_id", "in", chunk))),
    ),
  );
  snaps.forEach((snap) => {
    snap.docs.forEach((d) => {
      const item = newsSeenFromMap(d.data() as Record<string, unknown>, d.id);
      if (!result[item.newsId]) result[item.newsId] = [];
      result[item.newsId].push(item);
    });
  });
  return result;
}

async function compressNewsImage(file: File, maxDim = 1280): Promise<File> {
  if (
    typeof document === "undefined" ||
    !file.type.startsWith("image/") ||
    file.type === "image/gif"
  ) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      if (scale >= 1 && file.size <= 600_000) {
        resolve(file);
        return;
      }
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, "");
          resolve(new File([blob], `${baseName}.jpg`, { type: "image/jpeg" }));
        },
        "image/jpeg",
        0.82,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadNewsImages(
  companyId: string,
  files: File[],
  onProgress?: (pct: number) => void,
): Promise<string[]> {
  if (files.length === 0) {
    onProgress?.(100);
    return [];
  }
  let completed = 0;
  onProgress?.(5);
  const urls = await Promise.all(
    files.map(async (file, idx) => {
      const compressed = await compressNewsImage(file);
      const safeName = compressed.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const url = await uploadStorageFile(
        `news/${companyId}/${Date.now()}_${idx}_${safeName}`,
        compressed,
      );
      completed += 1;
      onProgress?.(Math.round((completed / files.length) * 100));
      return url;
    }),
  );
  return urls;
}

export async function saveNewsCF(params: {
  newsId?: string;
  companyId: string;
  title: string;
  description: string;
  publicAt: Date;
  expiredAt: Date;
  images: string[];
  createdBy: string;
  lang?: "en" | "km";
}): Promise<unknown> {
  const payload = {
    ...(params.newsId ? { newsId: params.newsId } : {}),
    company_id: params.companyId,
    title: params.title.trim(),
    description: params.description,
    public_at: params.publicAt.toISOString(),
    expired_at: params.expiredAt.toISOString(),
    images_url: params.images,
    images: params.images,
    created_by: params.createdBy,
    isUpdate: Boolean(params.newsId),
  };

  try {
    return await callFunction("createNews", {
      body: payload,
      lang: params.lang ?? "en",
    });
  } catch (err) {
    if (err instanceof ApiRejectedError && err.statusCode < 500) {
      throw err;
    }
    const batch = writeBatch(db);
    const newsRef = params.newsId
      ? doc(db, "news", params.newsId)
      : doc(collection(db, "news"));
    const now = Timestamp.now();
    batch.set(
      newsRef,
      {
        company_id: params.companyId,
        title: params.title.trim(),
        description: params.description,
        public_at: Timestamp.fromDate(params.publicAt),
        expired_at: Timestamp.fromDate(params.expiredAt),
        images_url: params.images,
        created_by: params.createdBy,
        updated_at: now,
        ...(params.newsId ? {} : { created_at: now }),
      },
      { merge: true },
    );

    if (!params.newsId) {
      const employees = await fetchCompanyEmployees(params.companyId).catch(() => []);
      const activeEmployees = employees.filter((e) => e.isActive && !e.isDeleted);
      activeEmployees.slice(0, 450).forEach((emp) => {
        const notifRef = doc(collection(db, "notifications"));
        batch.set(notifRef, {
          company_id: params.companyId,
          employee_in_company_id: emp.id,
          user_id: emp.userId,
          target_role: "employee",
          title: params.title.trim(),
          body: "New company announcement published.",
          type: "news",
          news_id: newsRef.id,
          seen: false,
          created_at: now,
        });
      });
    }

    await batch.commit();
    return { ok: true, id: newsRef.id, fallback: true };
  }
}

export async function deleteNewsById(newsId: string): Promise<void> {
  await deleteDoc(doc(db, "news", newsId));
}
