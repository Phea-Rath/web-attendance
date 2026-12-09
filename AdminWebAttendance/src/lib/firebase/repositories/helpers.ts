import {
  type CollectionReference,
  type DocumentData,
  type QueryConstraint,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "@/lib/firebase/config";
import { type Profile, profileFromMap } from "@/types/models";

export function chunkArray<T>(items: T[], size = 30): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function chunkedWhereIn<T>(
  colRef: CollectionReference<DocumentData>,
  field: string,
  values: string[],
  mapper: (data: Record<string, unknown>, id: string) => T,
  extraConstraints: QueryConstraint[] = [],
): Promise<T[]> {
  const unique = Array.from(new Set(values.filter(Boolean)));
  if (unique.length === 0) return [];
  const results: T[] = [];
  const batches = chunkArray(unique, 30);
  await Promise.all(
    batches.map(async (batch) => {
      const q = query(colRef, where(field, "in", batch), ...extraConstraints);
      const snap = await getDocs(q);
      snap.forEach((docSnap) => {
        results.push(mapper(docSnap.data() as Record<string, unknown>, docSnap.id));
      });
    }),
  );
  return results;
}

/**
 * Firestore rules allow `get` on individual /profiles/{id} docs while restricting `list`.
 * Lookup profiles individually by ID instead of batch `whereIn` queries.
 */
export async function fetchProfilesByUserIds(userIds: string[]): Promise<Record<string, Profile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  if (unique.length === 0) return {};
  const map: Record<string, Profile> = {};
  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, "profiles", uid));
        if (snap.exists()) {
          const parsed = profileFromMap(snap.data() as Record<string, unknown>, snap.id);
          map[uid] = parsed;
          if (parsed.userId) map[parsed.userId] = parsed;
        }
      } catch {
        // Ignore individual permission/missing doc failures
      }
    }),
  );
  return map;
}

/** Largest image the storage rules accept. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export async function uploadStorageFile(path: string, file: File): Promise<string> {
  if (!(file.type || "image/jpeg").startsWith("image/")) {
    throw new Error("Please choose an image file. / សូមជ្រើសរូបភាព។");
  }
  if (file.size >= MAX_UPLOAD_BYTES) {
    throw new Error("The image must be smaller than 5 MB. / រូបភាពត្រូវតូចជាង 5 MB។");
  }
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, {
    contentType: file.type || "image/jpeg",
  });
  return getDownloadURL(storageRef);
}
