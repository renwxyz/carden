import type { SubscriptionPlan } from "@/types/api";

// Normal retail anchor prices used to display launch promo discounts when active price is lower.
const NORMAL_PRICE_ANCHORS: Record<string, number> = {
  "premium-monthly": 29000,
  "premium-yearly": 249000,
};

export interface PlanPromoDisplay {
  hasDiscount: boolean;
  originalPriceIDR: number | null;
  discountPercent: number | null;
  monthlyEquivalentIDR: number | null;
}

export function formatIDR(amount: number): string {
  if (amount <= 0) return "Rp0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPlanDuration(days: number): string {
  if (days <= 0) return "selamanya";
  if (days === 30) return "/ bulan";
  if (days === 365) return "/ tahun";
  return `/ ${days} hari`;
}

export function getPlanPromoDisplay(plan: SubscriptionPlan): PlanPromoDisplay {
  const anchor = NORMAL_PRICE_ANCHORS[plan.code];
  const hasDiscount =
    plan.tier === "premium" &&
    plan.price_idr > 0 &&
    typeof anchor === "number" &&
    anchor > plan.price_idr;

  const discountPercent = hasDiscount
    ? Math.round(((anchor - plan.price_idr) / anchor) * 100)
    : null;

  const monthlyEquivalentIDR =
    plan.price_idr > 0 && plan.duration_days >= 300
      ? Math.round(plan.price_idr / 12)
      : null;

  return {
    hasDiscount,
    originalPriceIDR: hasDiscount ? anchor : null,
    discountPercent,
    monthlyEquivalentIDR,
  };
}
