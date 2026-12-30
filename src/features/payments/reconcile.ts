import "server-only";
import { getDb, inTransaction } from "@/lib/database/client";
import { PaymentProviderError } from "@/lib/payments/types";
import { logger } from "@/lib/security/logger";
import { cancelUnpaidOrder, lockOrder, lockPayment, settlePayment } from "./settlement";

/** After this long an unreachable provider no longer keeps stock reserved. */
const GIVE_UP_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Closes one unpaid order. The provider is asked first, so an order that was
 * paid at the last moment is confirmed instead of cancelled. If the provider
 * cannot be reached the order stays open and is retried later.
 */
export async function closeUnpaidOrder(orderId: string): Promise<"CLOSED" | "KEPT"> {
  const payments = await getDb().payment.findMany({
    where: { orderId, status: { in: ["PENDING", "PROCESSING"] } },
  });
  for (const payment of payments) {
    try {
      const state = await settlePayment(payment.id);
      if (state === "PAID" || state === "REVIEW") return "KEPT";
    } catch (error) {
      const uncertain = !(error instanceof PaymentProviderError) || error.uncertain;
      const tooOld = Date.now() - payment.createdAt.getTime() > GIVE_UP_AFTER_MS;
      if (uncertain && !tooOld) {
        logger.warn("payment.close_postponed", { paymentId: payment.id, error });
        return "KEPT";
      }
      // A definite provider error means there is no completed payment. If one
      // arrives anyway, settlement handles it as a late payment.
    }
  }
  return inTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status !== "PENDING") return "KEPT";
    const open = await tx.payment.findMany({
      where: { orderId, status: { in: ["PENDING", "PROCESSING"] } },
    });
    for (const { id } of open) {
      const payment = await lockPayment(tx, id);
      if (payment.fraudStatus === "REVIEW") return "KEPT";
      await tx.payment.update({ where: { id }, data: { status: "CANCELLED" } });
    }
    await cancelUnpaidOrder(tx, order, "CANCELLED");
    return "CLOSED";
  });
}

/** Run every few minutes. See docs/payment-flow.md and docs/deployment.md. */
export async function reconcilePayments(options: { limit?: number } = {}) {
  const limit = options.limit ?? 50;
  const now = new Date();
  const summary = { checked: 0, closed: 0, errors: 0 };

  // 1. Payments that should have an answer by now (missed callback or webhook),
  //    including those still under provider review.
  const waiting = await getDb().payment.findMany({
    where: {
      status: "PROCESSING",
      providerToken: { not: null },
      createdAt: { lt: new Date(now.getTime() - 2 * 60 * 1000) },
      order: {
        OR: [{ expiresAt: { gt: now } }, { payments: { some: { fraudStatus: "REVIEW" } } }],
      },
    },
    orderBy: [{ lastCheckedAt: { sort: "asc", nulls: "first" } }],
    take: limit,
    select: { id: true },
  });
  for (const { id } of waiting) {
    summary.checked += 1;
    try {
      await settlePayment(id);
    } catch (error) {
      if (!(error instanceof PaymentProviderError) || error.uncertain) summary.errors += 1;
      await getDb().payment.update({ where: { id }, data: { lastCheckedAt: new Date() } });
    }
  }

  // 2. Orders whose reservation has expired.
  const expired = await getDb().order.findMany({
    where: { status: "PENDING", expiresAt: { lt: now } },
    orderBy: { expiresAt: "asc" },
    take: limit,
    select: { id: true },
  });
  for (const { id } of expired) {
    try {
      if ((await closeUnpaidOrder(id)) === "CLOSED") summary.closed += 1;
    } catch (error) {
      summary.errors += 1;
      logger.error("payment.reconcile_failed", { orderId: id, error });
    }
  }
  return summary;
}

/**
 * Called at checkout so stock held by abandoned orders frees up even between
 * scheduled runs, and so a customer's own earlier attempt never blocks them.
 */
export async function closeOrdersBlockingCheckout(input: {
  userId: string;
  productIds: string[];
  idempotencyKey: string;
}) {
  const orders = await getDb().order.findMany({
    where: {
      status: "PENDING",
      OR: [
        { userId: input.userId, idempotencyKey: { not: input.idempotencyKey } },
        {
          expiresAt: { lt: new Date() },
          reservations: { some: { productId: { in: input.productIds }, status: "ACTIVE" } },
        },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 5,
    select: { id: true },
  });
  for (const { id } of orders) {
    try {
      await closeUnpaidOrder(id);
    } catch (error) {
      logger.warn("payment.close_failed", { orderId: id, error });
    }
  }
}

/** Asks the provider again when an open payment was last checked a while ago. */
export async function refreshStalePayment(orderId: string): Promise<boolean> {
  const before = new Date(Date.now() - 10_000);
  const payment = await getDb().payment.findFirst({
    where: {
      orderId,
      status: "PROCESSING",
      providerToken: { not: null },
      OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: before } }],
    },
    select: { id: true },
  });
  if (!payment) return false;
  await getDb().payment.update({ where: { id: payment.id }, data: { lastCheckedAt: new Date() } });
  try {
    await settlePayment(payment.id);
  } catch (error) {
    logger.warn("payment.refresh_failed", { paymentId: payment.id, error });
  }
  return true;
}
