import "server-only";
import type { OrderModel, PaymentModel } from "@/generated/prisma/models";
import { recordAudit } from "@/features/admin/audit";
import { redeemCoupon, releaseCoupon } from "@/features/orders/coupons";
import { commitStock, releaseStock } from "@/features/orders/inventory";
import { getDb, inTransaction, type Tx } from "@/lib/database/client";
import { enqueueEmail } from "@/lib/email/outbox";
import { getPaymentProvider } from "@/lib/payments/provider";
import type { PaymentResult } from "@/lib/payments/types";
import { logger } from "@/lib/security/logger";

/**
 * Settlement is the only code that can mark an order as paid.
 *
 * It is driven by the browser callback, webhooks and reconciliation alike. Each
 * of those merely says "look at payment X"; the facts always come from
 * provider.retrievePayment(). Row locks plus a re-check of the current state
 * make it idempotent and safe for duplicate, late or out-of-order triggers.
 */
export type SettlementState = "PAID" | "FAILED" | "PENDING" | "REVIEW" | "MISMATCH";

const PAID_STATES = new Set(["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"]);

/** Order first, then payment. Every writer uses this order, so no deadlocks. */
export async function lockOrder(tx: Tx, orderId: string): Promise<OrderModel> {
  await tx.$queryRaw`SELECT 1 FROM "orders" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
  return tx.order.findUniqueOrThrow({ where: { id: orderId } });
}

export async function lockPayment(tx: Tx, paymentId: string): Promise<PaymentModel> {
  await tx.$queryRaw`SELECT 1 FROM "payments" WHERE "id" = ${paymentId}::uuid FOR UPDATE`;
  return tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
}

export async function settlePayment(paymentId: string): Promise<SettlementState> {
  const payment = await getDb().payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (PAID_STATES.has(payment.status)) return "PAID";
  if (!payment.providerToken) return "PENDING";

  // The network call happens before any lock is taken.
  const result = await getPaymentProvider(payment.provider).retrievePayment({
    token: payment.providerToken,
    conversationId: payment.id,
  });
  return applyPaymentResult(payment.id, result);
}

function findMismatches(payment: PaymentModel, result: PaymentResult): string[] {
  const mismatches: string[] = [];
  if (result.token !== payment.providerToken) mismatches.push("TOKEN");
  if (result.conversationId !== payment.id) mismatches.push("CONVERSATION");
  if (result.basketId !== payment.orderId) mismatches.push("BASKET");
  if (result.currency !== payment.currency) mismatches.push("CURRENCY");
  if (result.paidMinor !== payment.amountMinor) mismatches.push("AMOUNT");
  if (!result.providerPaymentId) mismatches.push("REFERENCE");
  return mismatches;
}

export async function applyPaymentResult(
  paymentId: string,
  result: PaymentResult,
): Promise<SettlementState> {
  const { orderId } = await getDb().payment.findUniqueOrThrow({
    where: { id: paymentId },
    select: { orderId: true },
  });

  return inTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const payment = await lockPayment(tx, paymentId);
    if (PAID_STATES.has(payment.status)) return "PAID";
    const now = new Date();

    if (result.outcome === "PENDING") {
      await tx.payment.update({ where: { id: paymentId }, data: { lastCheckedAt: now } });
      return "PENDING";
    }

    if (result.outcome === "FAILED" || result.risk === "REJECTED") {
      const failureCode = result.risk === "REJECTED" ? "RISK_REJECTED" : result.failureCode;
      await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: "FAILED",
          fraudStatus: result.risk,
          failureCode: failureCode ?? "PAYMENT_FAILED",
          lastCheckedAt: now,
        },
      });
      await cancelUnpaidOrder(tx, order, "FAILED");
      return "FAILED";
    }

    // From here on the provider reports money was taken. Believe it only if
    // every reference matches this exact attempt.
    const mismatches = findMismatches(payment, result);
    if (result.providerPaymentId) {
      const other = await tx.payment.findFirst({
        where: {
          provider: payment.provider,
          providerPaymentId: result.providerPaymentId,
          id: { not: paymentId },
        },
        select: { id: true },
      });
      if (other) mismatches.push("REFERENCE_REUSED");
    }
    if (mismatches.length > 0) {
      logger.error("payment.mismatch", { paymentId, orderId, mismatches });
      await tx.payment.update({
        where: { id: paymentId },
        data: { lastCheckedAt: now, failureCode: "MISMATCH" },
      });
      if (order.reviewReason !== "PAYMENT_MISMATCH") {
        await flagForReview(tx, orderId, "PAYMENT_MISMATCH");
        await recordAudit(
          {
            actorId: null,
            action: "payment.mismatch",
            entityType: "payment",
            entityId: paymentId,
            metadata: { mismatches },
          },
          tx,
        );
      }
      return "MISMATCH";
    }

    if (result.risk !== "APPROVED") {
      // Provider is still reviewing the payment. Hold the stock; do not fulfil.
      await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: "PROCESSING",
          fraudStatus: "REVIEW",
          providerPaymentId: result.providerPaymentId,
          lastCheckedAt: now,
        },
      });
      await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "PROCESSING" } });
      return "REVIEW";
    }

    await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: "SUCCEEDED",
        fraudStatus: "APPROVED",
        failureCode: null,
        providerPaymentId: result.providerPaymentId,
        providerItems: result.items,
        paidAt: now,
        lastCheckedAt: now,
      },
    });
    await completePaidOrder(tx, order, payment);
    return "PAID";
  });
}

async function flagForReview(tx: Tx, orderId: string, reviewReason: string) {
  await tx.order.update({ where: { id: orderId }, data: { needsReview: true, reviewReason } });
}

async function completePaidOrder(tx: Tx, order: OrderModel, payment: PaymentModel) {
  const audit = (action: string) =>
    recordAudit(
      {
        actorId: null,
        action,
        entityType: "order",
        entityId: order.id,
        metadata: { paymentId: payment.id, amountMinor: payment.amountMinor },
      },
      tx,
    );

  if (order.confirmedAt) {
    // A second successful payment for an order that is already paid.
    await flagForReview(tx, order.id, "DUPLICATE_PAYMENT");
    await audit("order.duplicate_payment");
    return;
  }

  const late = order.status === "CANCELLED";
  if (!(await commitStock(tx, order.id))) {
    // Paid after the reservation expired and the stock is gone: record the
    // money, fulfil nothing, and ask an administrator to refund it.
    await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "SUCCEEDED" } });
    await flagForReview(tx, order.id, "LATE_PAYMENT_OUT_OF_STOCK");
    await audit("order.late_payment_out_of_stock");
    return;
  }

  const items = await tx.orderItem.findMany({ where: { orderId: order.id } });
  const digitalOnly = items.every((item) => item.productType === "DIGITAL");
  const now = new Date();
  await tx.order.update({
    where: { id: order.id },
    data: {
      status: digitalOnly ? "COMPLETED" : "CONFIRMED",
      paymentStatus: "SUCCEEDED",
      fulfillmentStatus: digitalOnly ? "FULFILLED" : "UNFULFILLED",
      confirmedAt: now,
      cancelledAt: null,
    },
  });
  await redeemCoupon(tx, order.id);

  for (const item of items) {
    if (item.productType !== "DIGITAL" || !item.productId) continue;
    await tx.entitlement.upsert({
      where: { orderItemId: item.id },
      create: { userId: order.userId, productId: item.productId, orderItemId: item.id },
      update: {},
    });
  }

  if (order.fromCart) {
    const cart = await tx.cart.findUnique({
      where: { userId: order.userId },
      include: { items: true },
    });
    for (const cartItem of cart?.items ?? []) {
      const bought = items.find((item) => item.productId === cartItem.productId)?.quantity ?? 0;
      if (bought === 0) continue;
      if (cartItem.quantity <= bought) await tx.cartItem.delete({ where: { id: cartItem.id } });
      else {
        await tx.cartItem.update({
          where: { id: cartItem.id },
          data: { quantity: cartItem.quantity - bought },
        });
      }
    }
    if (cart?.couponCode && cart.couponCode === order.couponCode) {
      await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
    }
  }

  const envelope = { recipient: order.customerEmail, locale: order.locale };
  await enqueueEmail(tx, {
    ...envelope,
    template: "orderConfirmation",
    data: { orderId: order.id },
    dedupeKey: `order-confirmation:${order.id}`,
  });
  await enqueueEmail(tx, {
    ...envelope,
    template: "paymentConfirmation",
    data: { orderId: order.id, paymentId: payment.id },
    dedupeKey: `payment-confirmation:${payment.id}`,
  });
  await audit(late ? "order.confirmed_after_expiry" : "order.confirmed");
}

/**
 * Cancels an order nobody paid for and returns its stock and coupon. Does
 * nothing when the order is already confirmed or cancelled.
 */
export async function cancelUnpaidOrder(
  tx: Tx,
  order: OrderModel,
  paymentStatus: "FAILED" | "CANCELLED",
) {
  if (order.status !== "PENDING") return;
  await releaseStock(tx, order.id);
  await releaseCoupon(tx, order.id);
  await tx.order.update({
    where: { id: order.id },
    data: {
      status: "CANCELLED",
      paymentStatus,
      fulfillmentStatus: "CANCELLED",
      cancelledAt: new Date(),
    },
  });
}
