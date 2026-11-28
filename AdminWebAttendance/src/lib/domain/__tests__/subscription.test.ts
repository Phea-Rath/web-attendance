import { describe, expect, it } from "vitest";
import {
  combineSubscriptions,
  getDaysRemaining,
  isSubscriptionExpired,
  resolveEffectiveBranchLimit,
  resolvePlanName,
  subscriptionFromMap,
} from "@/lib/domain/subscription";
import { subscriptionPlanFromMap } from "@/types/models";

describe("subscription domain logic", () => {
  it("resolves plan tier names correctly from userLimit", () => {
    expect(resolvePlanName(5)).toBe("Basic");
    expect(resolvePlanName(30)).toBe("Standard");
    expect(resolvePlanName(60)).toBe("Platinum");
    expect(resolvePlanName(100)).toBe("Premium");
  });

  it("chains consecutive active subscriptions and aggregates limits", () => {
    const now = new Date("2026-06-15T12:00:00Z");
    const sub1 = subscriptionFromMap(
      {
        company_id: "comp1",
        is_active: 1,
        start_date: "2026-06-01T00:00:00Z",
        term: "1",
        section: "month",
        user_limit: 30,
        branch_limit: 3,
        amount: 29,
        bank: "ABA",
        transaction_id: "TX1",
      },
      "s1",
    );
    const sub2 = subscriptionFromMap(
      {
        company_id: "comp1",
        is_active: 1,
        start_date: "2026-06-10T00:00:00Z",
        term: "1",
        section: "month",
        user_limit: 60,
        branch_limit: 5,
        amount: 59,
        bank: "ABA",
        transaction_id: "TX2",
      },
      "s2",
    );

    const combined = combineSubscriptions([sub1, sub2], "comp1", now);
    expect(combined).not.toBeNull();
    expect(combined!.userLimit).toBe(60);
    expect(combined!.branchLimit).toBe(5);
    expect(combined!.amount).toBe(88);
    expect(combined!.id).toBe("s1,s2");
    expect(isSubscriptionExpired(combined, now)).toBe(false);
    expect(getDaysRemaining(combined, now)).toBeGreaterThan(30);
  });

  it("detects expired subscriptions and falls back to plan catalog branch_limit", () => {
    const expiredSub = subscriptionFromMap(
      {
        company_id: "comp1",
        is_active: 1,
        start_date: "2025-01-01T00:00:00Z",
        term: "1",
        section: "month",
        user_limit: 60,
      },
      "s_old",
    );
    expect(
      isSubscriptionExpired(expiredSub, new Date("2026-01-01T00:00:00Z")),
    ).toBe(true);

    const plans = [
      subscriptionPlanFromMap({ name: "Basic", user_limit: 5, branch_limit: 1 }, "p1"),
      subscriptionPlanFromMap({ name: "Standard", user_limit: 30, branch_limit: 3 }, "p2"),
      subscriptionPlanFromMap({ name: "Platinum", user_limit: 60, branch_limit: 5 }, "p3"),
    ];
    expect(resolveEffectiveBranchLimit(expiredSub, plans)).toBe(5);
  });
});
