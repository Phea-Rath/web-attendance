import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { type LoginDevice, loginDeviceFromMap } from "@/types/models";
import { chunkArray, chunkedWhereIn } from "@/lib/firebase/repositories/helpers";

export async function fetchLoginDevicesByUserIds(
  userIds: string[],
): Promise<LoginDevice[]> {
  const list = await chunkedWhereIn(
    collection(db, "login_devices"),
    "user_id",
    userIds,
    loginDeviceFromMap,
  );
  return list.sort((a, b) => (b.loginAt?.getTime() ?? 0) - (a.loginAt?.getTime() ?? 0));
}

export function subscribeLoginDevicesByUserIds(
  userIds: string[],
  onData: (devices: LoginDevice[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  if (unique.length === 0) {
    onData([]);
    return () => {};
  }
  const chunks = chunkArray(unique, 30);
  const byChunk: Record<number, LoginDevice[]> = {};

  const unsubs = chunks.map((batch, idx) =>
    onSnapshot(
      query(collection(db, "login_devices"), where("user_id", "in", batch)),
      (snap) => {
        byChunk[idx] = snap.docs.map((d) =>
          loginDeviceFromMap(d.data() as Record<string, unknown>, d.id),
        );
        const merged = Object.values(byChunk)
          .flat()
          .sort((a, b) => (b.loginAt?.getTime() ?? 0) - (a.loginAt?.getTime() ?? 0));
        onData(merged);
      },
      (err) => onError?.(err),
    ),
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function deleteLoginDevice(id: string): Promise<void> {
  await deleteDoc(doc(db, "login_devices", id));
}
