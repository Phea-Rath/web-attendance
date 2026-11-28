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

export async function fetchTelegramSetting(
  companyId: string,
): Promise<TelegramService | null> {
  const tsDoc = await getDoc(doc(db, "telegram_services", companyId)).catch(() => null);
  if (tsDoc?.exists()) {
    return telegramServiceFromMap({ company_id: companyId, ...tsDoc.data() });
  }
  const byField = await getDocs(
    query(
      collection(db, "telegram_services"),
      where("company_id", "==", companyId),
      limit(1),
    ),
  ).catch(() => null);
  if (byField && !byField.empty) {
    return telegramServiceFromMap({
      company_id: companyId,
      ...byField.docs[0].data(),
    });
  }
  const compSnap = await getDoc(doc(db, "companies", companyId)).catch(() => null);
  if (!compSnap?.exists()) return null;
  const data = compSnap.data();
  if (!data.chat_id && !data.telegram_name) return null;
  return telegramServiceFromMap({ company_id: companyId, ...data });
}

export async function saveTelegramSetting(params: {
  companyId: string;
  chatId: string;
  telegramName: string;
  reportTime: string;
  enabled: boolean;
}): Promise<void> {
  const payload = {
    company_id: params.companyId,
    chat_id: params.chatId.trim(),
    telegram_name: params.telegramName.trim(),
    report_time: params.reportTime,
    telegram_service_enabled: params.enabled,
    updated_at: Timestamp.now(),
  };
  await Promise.all([
    setDoc(doc(db, "telegram_services", params.companyId), payload, { merge: true }),
    setDoc(doc(db, "companies", params.companyId), payload, { merge: true }).catch(() => {}),
  ]);
}

export async function unlinkTelegramSetting(companyId: string): Promise<void> {
  const clear = {
    chat_id: null,
    telegram_name: null,
    telegram_service_enabled: false,
    updated_at: Timestamp.now(),
  };
  await Promise.all([
    updateDoc(doc(db, "telegram_services", companyId), clear).catch(() => {}),
    updateDoc(doc(db, "companies", companyId), clear).catch(() => {}),
  ]);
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
