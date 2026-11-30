import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { callFunction } from "@/lib/api/client";
import { type TelegramService, telegramServiceFromMap } from "@/types/models";
import type { AppLanguage } from "@/providers/I18nProvider";

export function telegramDocId(companyId: string, branchId?: string | null): string {
  return branchId ? `${companyId}_${branchId}` : companyId;
}

export async function fetchAllTelegramSettings(
  companyId: string,
): Promise<TelegramService[]> {
  const snap = await getDocs(
    query(
      collection(db, "telegram_services"),
      where("company_id", "==", companyId),
    ),
  ).catch(() => null);
  if (!snap || snap.empty) return [];
  return snap.docs.map((d) =>
    telegramServiceFromMap({ company_id: companyId, ...d.data() }, d.id),
  );
}

export async function fetchTelegramSetting(
  companyId: string,
  branchId?: string | null,
): Promise<TelegramService | null> {
  const docId = telegramDocId(companyId, branchId);
  const tsDoc = await getDoc(doc(db, "telegram_services", docId)).catch(() => null);
  if (tsDoc?.exists()) {
    return telegramServiceFromMap({ company_id: companyId, ...tsDoc.data() }, tsDoc.id);
  }
  if (branchId) {
    const byBranch = await getDocs(
      query(
        collection(db, "telegram_services"),
        where("company_id", "==", companyId),
        where("branch_id", "==", branchId),
        limit(1),
      ),
    ).catch(() => null);
    if (byBranch && !byBranch.empty) {
      return telegramServiceFromMap(
        { company_id: companyId, ...byBranch.docs[0].data() },
        byBranch.docs[0].id,
      );
    }
    return null;
  }
  const byField = await getDocs(
    query(
      collection(db, "telegram_services"),
      where("company_id", "==", companyId),
    ),
  ).catch(() => null);
  const companyWideDoc = byField?.docs.find((d) => !d.data().branch_id);
  if (companyWideDoc) {
    return telegramServiceFromMap(
      { company_id: companyId, ...companyWideDoc.data() },
      companyWideDoc.id,
    );
  }
  const compSnap = await getDoc(doc(db, "companies", companyId)).catch(() => null);
  if (!compSnap?.exists()) return null;
  const data = compSnap.data();
  if (!data.chat_id && !data.telegram_name) return null;
  return telegramServiceFromMap({ company_id: companyId, ...data }, companyId);
}

export async function saveTelegramSetting(params: {
  companyId: string;
  branchId?: string | null;
  chatId: string;
  telegramName: string;
  reportTime: string;
  enabled: boolean;
}): Promise<void> {
  const docId = telegramDocId(params.companyId, params.branchId);
  const payload = {
    company_id: params.companyId,
    branch_id: params.branchId || null,
    chat_id: params.chatId.trim(),
    telegram_name: params.telegramName.trim(),
    report_time: params.reportTime,
    telegram_service_enabled: params.enabled,
    updated_at: Timestamp.now(),
  };
  const ops: Array<Promise<unknown>> = [
    setDoc(doc(db, "telegram_services", docId), payload, { merge: true }),
  ];
  if (!params.branchId) {
    ops.push(
      setDoc(doc(db, "companies", params.companyId), payload, { merge: true }).catch(() => {}),
    );
  }
  await Promise.all(ops);
}

export async function unlinkTelegramSetting(
  companyId: string,
  branchId?: string | null,
): Promise<void> {
  const docId = telegramDocId(companyId, branchId);
  const clear = {
    chat_id: null,
    telegram_name: null,
    telegram_service_enabled: false,
    updated_at: Timestamp.now(),
  };
  const ops: Array<Promise<unknown>> = [
    updateDoc(doc(db, "telegram_services", docId), clear).catch(() => {}),
  ];
  if (!branchId) {
    ops.push(
      updateDoc(doc(db, "companies", companyId), clear).catch(() => {}),
    );
  }
  await Promise.all(ops);
}

export async function getTelegramChatInfoCF(
  companyId: string,
  chatId: string,
  lang: AppLanguage = "en",
): Promise<Record<string, unknown>> {
  return callFunction("telegramProxy", {
    body: { action: "getChat", companyId, chatId: chatId.trim() },
    lang,
  });
}

export async function getTelegramBotUpdatesCF(
  companyId: string,
  lang: AppLanguage = "en",
): Promise<Record<string, unknown>> {
  return callFunction("telegramProxy", {
    body: { action: "getUpdates", companyId },
    lang,
  });
}
