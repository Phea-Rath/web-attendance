import {
  Timestamp,
  addDoc,
  collection,
  getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { callFunction } from "@/lib/api/client";
import {
  type AboutSystems,
  DEFAULT_ABOUT_SYSTEMS,
  type PlanFeature,
  type SubscriptionPlan,
  aboutSystemsFromMap,
  planFeatureFromMap,
  subscriptionPlanFromMap,
} from "@/types/models";
import type { AppLanguage } from "@/providers/I18nProvider";

export async function fetchPlansAndFeatures(): Promise<{
  plans: SubscriptionPlan[];
  features: Record<string, PlanFeature>;
}> {
  const [plansSnap, featuresSnap] = await Promise.all([
    getDocs(collection(db, "subscription_plans")),
    getDocs(collection(db, "plan_features")),
  ]);
  const plans = plansSnap.docs
    .map((d) => subscriptionPlanFromMap(d.data() as Record<string, unknown>, d.id))
    .sort((a, b) => a.userLimit - b.userLimit);
  const features: Record<string, PlanFeature> = {};
  featuresSnap.docs.forEach((d) => {
    features[d.id] = planFeatureFromMap(d.data() as Record<string, unknown>, d.id);
  });
  return { plans, features };
}

export async function activateSubscriptionTokenCF(
  companyId: string,
  token: string,
  lang: AppLanguage = "en",
): Promise<Record<string, unknown>> {
  return callFunction("activateSubscriptionToken", {
    body: { companyId, token: token.trim() },
    lang,
  });
}

export async function fetchAboutSystems(): Promise<AboutSystems> {
  try {
    const snap = await getDocs(collection(db, "about_systems"));
    if (snap.empty) return DEFAULT_ABOUT_SYSTEMS;
    const first = snap.docs[0];
    return aboutSystemsFromMap(first.data() as Record<string, unknown>, first.id);
  } catch {
    return DEFAULT_ABOUT_SYSTEMS;
  }
}

export async function submitUserFeedback(params: {
  userId: string;
  companyId?: string | null;
  rating: number;
  message: string;
  contact?: string;
}): Promise<void> {
  await addDoc(collection(db, "feedback"), {
    created_by: params.userId,
    user_id: params.userId,
    company_id: params.companyId ?? null,
    rating: params.rating,
    message: params.message.trim(),
    contact: params.contact?.trim() ?? "",
    platform: "web",
    created_at: Timestamp.now(),
  });
}

export async function fetchAdminReportCF(params: {
  companyId: string;
  period: string;
  startDate?: string;
  endDate?: string;
  departmentId?: string;
  employeeId?: string;
  lang?: AppLanguage;
}): Promise<Record<string, unknown>> {
  return callFunction("adminReport", {
    body: {
      companyId: params.companyId,
      period: params.period,
      startDate: params.startDate,
      endDate: params.endDate,
      departmentId: params.departmentId || undefined,
      employeeId: params.employeeId || undefined,
    },
    lang: params.lang,
  });
}
