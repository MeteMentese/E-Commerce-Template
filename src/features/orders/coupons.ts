import "server-only";
import type { Tx } from "@/lib/database/client";
import { AppError } from "@/lib/utils/errors";

/**
 * Reserves one use. The conditional UPDATE locks the coupon row, so the total
 * and per-customer limits hold under concurrency.
 */
export async function reserveCoupon(
  tx: Tx,
  input: { code: string; userId: string; orderId: string; amountMinor: number },
) {
  const rows = await tx.$queryRaw<{ id: string; perUserLimit: number | null }[]>`
    UPDATE "coupons" SET "used_count" = "used_count" + 1, "updated_at" = now()
    WHERE "code" = ${input.code} AND "is_active"
      AND ("starts_at" IS NULL OR "starts_at" <= now())
      AND ("expires_at" IS NULL OR "expires_at" > now())
      AND ("usage_limit" IS NULL OR "used_count" < "usage_limit")
    RETURNING "id", "per_user_limit" AS "perUserLimit"`;
  const coupon = rows[0];
  if (!coupon) throw new AppError("COUPON_LIMIT_REACHED");
  const used = await tx.couponRedemption.count({
    where: {
      couponId: coupon.id,
      userId: input.userId,
      status: { in: ["RESERVED", "REDEEMED"] },
    },
  });
  if (coupon.perUserLimit !== null && used >= coupon.perUserLimit) {
    throw new AppError("COUPON_ALREADY_USED");
  }
  await tx.couponRedemption.create({
    data: {
      couponId: coupon.id,
      userId: input.userId,
      orderId: input.orderId,
      amountMinor: input.amountMinor,
    },
  });
}

export async function releaseCoupon(tx: Tx, orderId: string) {
  const redemption = await tx.couponRedemption.findUnique({ where: { orderId } });
  if (redemption?.status !== "RESERVED") return;
  await tx.couponRedemption.update({ where: { orderId }, data: { status: "RELEASED" } });
  await tx.coupon.update({
    where: { id: redemption.couponId },
    data: { usedCount: { decrement: 1 } },
  });
}

/** The customer already paid the discounted price, so this never fails an order. */
export async function redeemCoupon(tx: Tx, orderId: string) {
  const redemption = await tx.couponRedemption.findUnique({ where: { orderId } });
  if (!redemption || redemption.status === "REDEEMED") return;
  if (redemption.status === "RELEASED") {
    await tx.$executeRaw`
      UPDATE "coupons" SET "used_count" = "used_count" + 1
      WHERE "id" = ${redemption.couponId}::uuid
        AND ("usage_limit" IS NULL OR "used_count" < "usage_limit")`;
  }
  await tx.couponRedemption.update({ where: { orderId }, data: { status: "REDEEMED" } });
}
