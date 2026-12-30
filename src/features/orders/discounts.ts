import type { ErrorCode } from "@/lib/utils/errors";
import { mulDivRound } from "@/lib/utils/money";

export type CouponRules = {
  type: "PERCENTAGE" | "FIXED_AMOUNT";
  value: number;
  minOrderMinor: number;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
};

export type CouponEvaluation = { ok: true; discountMinor: number } | { ok: false; code: ErrorCode };

export function evaluateCoupon(
  coupon: CouponRules,
  context: { subtotalMinor: number; customerUses: number; now?: Date },
): CouponEvaluation {
  const now = context.now ?? new Date();
  if (!coupon.isActive) return { ok: false, code: "COUPON_INACTIVE" };
  if (coupon.startsAt && coupon.startsAt > now) return { ok: false, code: "COUPON_NOT_STARTED" };
  if (coupon.expiresAt && coupon.expiresAt <= now) return { ok: false, code: "COUPON_EXPIRED" };
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, code: "COUPON_LIMIT_REACHED" };
  }
  if (coupon.perUserLimit !== null && context.customerUses >= coupon.perUserLimit) {
    return { ok: false, code: "COUPON_ALREADY_USED" };
  }
  if (context.subtotalMinor < coupon.minOrderMinor) {
    return { ok: false, code: "COUPON_MIN_ORDER" };
  }
  const raw =
    coupon.type === "PERCENTAGE"
      ? mulDivRound(context.subtotalMinor, coupon.value, 10_000)
      : coupon.value;
  return { ok: true, discountMinor: Math.min(raw, context.subtotalMinor) };
}
