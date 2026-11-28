import {
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { callFunction } from "@/lib/api/client";
import { type ShiftSwap, shiftSwapFromMap } from "@/types/models";
import type { AppLanguage } from "@/providers/I18nProvider";

export function subscribeCompanyShiftSwaps(
  companyId: string,
  statuses: string[],
  onData: (items: ShiftSwap[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, "shift_swaps"),
    where("company_id", "==", companyId),
    where("status", "in", statuses),
    orderBy("start_date"),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => shiftSwapFromMap(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => {
          if (a.status === "pending_owner" && b.status !== "pending_owner") return -1;
          if (a.status !== "pending_owner" && b.status === "pending_owner") return 1;
          return 0;
        });
      onData(list);
    },
    (err) => onError?.(err),
  );
}

export async function decideShiftSwapCF(params: {
  companyId: string;
  swapId: string;
  decision: "approve" | "reject" | "cancel";
  note?: string;
  lang?: AppLanguage;
}): Promise<Record<string, unknown>> {
  return callFunction("decideShiftSwap", {
    body: {
      companyId: params.companyId,
      swapId: params.swapId,
      decision: params.decision,
      note: params.note ?? "",
    },
    lang: params.lang,
  });
}
