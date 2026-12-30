import "server-only";
import type { UserModel } from "@/generated/prisma/models";
import { recordAudit } from "@/features/admin/audit";
import { restockOrder } from "@/features/orders/inventory";
import { getDb, inTransaction, isUniqueViolation, type Tx } from "@/lib/database/client";
import { enqueueEmail } from "@/lib/email/outbox";
import { getPaymentProvider } from "@/lib/payments/provider";
import { PaymentProviderError } from "@/lib/payments/types";
import { logger } from "@/lib/security/logger";
import { AppError } from "@/lib/utils/errors";
import { lockOrder, lockPayment } from "./settlement";

export type RefundRequest = {
  paymentId: string;
  amountMinor: number;
  reason: string;
  restock: boolean;
  /** Generated once per dialog, so a double click cannot refund twice. */
  idempotencyKey: string;
};

function assertAdmin(user: UserModel) {
  if (user.role !== "ADMIN" || user.deletedAt) throw new AppError("FORBIDDEN");
}

/** Everything not definitely failed counts against the refundable balance. */
async function committedRefunds(tx: Tx, paymentId: string): Promise<number> {
  const sum = await tx.refund.aggregate({
    where: { paymentId, status: { not: "FAILED" } },
    _sum: { amountMinor: true },
  });
  return sum._sum.amountMinor ?? 0;
}

export async function refundPayment(admin: UserModel, request: RefundRequest, ip: string) {
  assertAdmin(admin);
  const { orderId } = await getDb()
    .payment.findUniqueOrThrow({ where: { id: request.paymentId }, select: { orderId: true } })
    .catch(() => {
      throw new AppError("NOT_FOUND");
    });

  // 1. Claim the amount under a lock before any money moves.
  let claim;
  try {
    claim = await inTransaction(async (tx) => {
      await lockOrder(tx, orderId);
      const payment = await lockPayment(tx, request.paymentId);
      if (
        (payment.status !== "SUCCEEDED" && payment.status !== "PARTIALLY_REFUNDED") ||
        !payment.providerPaymentId
      ) {
        throw new AppError("REFUND_NOT_ALLOWED");
      }
      const available = payment.amountMinor - (await committedRefunds(tx, payment.id));
      if (
        !Number.isInteger(request.amountMinor) ||
        request.amountMinor <= 0 ||
        request.amountMinor > available
      ) {
        throw new AppError("REFUND_AMOUNT_INVALID");
      }
      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          orderId,
          idempotencyKey: request.idempotencyKey,
          amountMinor: request.amountMinor,
          currency: payment.currency,
          reason: request.reason,
          restock: request.restock,
          requestedById: admin.id,
        },
      });
      await recordAudit(
        {
          actorId: admin.id,
          action: "refund.requested",
          entityType: "refund",
          entityId: refund.id,
          metadata: { orderId, amountMinor: request.amountMinor },
        },
        tx,
      );
      return { refund, providerPaymentId: payment.providerPaymentId, provider: payment.provider };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // Same dialog submitted twice: report the first request's outcome.
    const first = await getDb().refund.findUniqueOrThrow({
      where: { idempotencyKey: request.idempotencyKey },
    });
    if (first.status === "SUCCEEDED") return first;
    throw new AppError(first.status === "FAILED" ? "REFUND_FAILED" : "REFUND_UNCERTAIN");
  }

  // 2. Ask the provider, holding no locks.
  try {
    const result = await getPaymentProvider(claim.provider).refundPayment({
      refundId: claim.refund.id,
      providerPaymentId: claim.providerPaymentId,
      amountMinor: request.amountMinor,
      currency: claim.refund.currency,
      ip,
    });
    if (result.outcome === "FAILED") {
      await finishRefund(claim.refund.id, admin.id, "FAILED", { failureCode: result.failureCode });
      throw new AppError("REFUND_FAILED");
    }
    return await finishRefund(claim.refund.id, admin.id, "SUCCEEDED", {
      providerRefundId: result.providerRefundId,
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    const uncertain = !(error instanceof PaymentProviderError) || error.uncertain;
    logger.error("refund.provider_error", { refundId: claim.refund.id, uncertain, error });
    await finishRefund(claim.refund.id, admin.id, uncertain ? "UNKNOWN" : "FAILED", {
      failureCode: error instanceof PaymentProviderError ? error.code : "INTERNAL",
    });
    throw new AppError(uncertain ? "REFUND_UNCERTAIN" : "REFUND_FAILED");
  }
}

/**
 * Settles a refund whose outcome was unknown, after an administrator has looked
 * it up in the provider's merchant panel.
 */
export async function resolveUncertainRefund(
  admin: UserModel,
  refundId: string,
  outcome: "SUCCEEDED" | "FAILED",
) {
  assertAdmin(admin);
  const refund = await getDb().refund.findUnique({ where: { id: refundId } });
  // PENDING covers a server that stopped between the two steps.
  const stale = refund?.status === "PENDING" && Date.now() - refund.createdAt.getTime() > 120_000;
  if (!refund || (refund.status !== "UNKNOWN" && !stale)) throw new AppError("REFUND_NOT_ALLOWED");
  return finishRefund(refundId, admin.id, outcome, {});
}

async function finishRefund(
  refundId: string,
  actorId: string,
  status: "SUCCEEDED" | "FAILED" | "UNKNOWN",
  details: { providerRefundId?: string | null; failureCode?: string },
) {
  const { orderId, paymentId } = await getDb().refund.findUniqueOrThrow({
    where: { id: refundId },
    select: { orderId: true, paymentId: true },
  });
  return inTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const payment = await lockPayment(tx, paymentId);
    const current = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (current.status === "SUCCEEDED" || current.status === "FAILED") return current;

    const refund = await tx.refund.update({
      where: { id: refundId },
      data: {
        status,
        providerRefundId: details.providerRefundId ?? null,
        failureCode: details.failureCode ?? null,
      },
    });
    await recordAudit(
      {
        actorId,
        action: `refund.${status.toLowerCase()}`,
        entityType: "refund",
        entityId: refundId,
        metadata: { orderId, amountMinor: refund.amountMinor },
      },
      tx,
    );
    if (status !== "SUCCEEDED") return refund;

    const refundedMinor = payment.refundedMinor + refund.amountMinor;
    const paymentStatus = refundedMinor === payment.amountMinor ? "REFUNDED" : "PARTIALLY_REFUNDED";
    await tx.payment.update({
      where: { id: paymentId },
      data: { refundedMinor, status: paymentStatus },
    });

    // An order can hold a second, duplicate payment. Refunding that one must
    // not cancel the order or take away what the first payment bought.
    const otherPaid = await tx.payment.count({
      where: {
        orderId,
        id: { not: paymentId },
        status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] },
      },
    });
    if (otherPaid === 0) {
      const full = paymentStatus === "REFUNDED";
      const notShipped = ["UNFULFILLED", "PROCESSING"].includes(order.fulfillmentStatus);
      await tx.order.update({
        where: { id: orderId },
        data: {
          paymentStatus,
          ...(full
            ? {
                needsReview: false,
                ...(notShipped
                  ? {
                      status: "CANCELLED",
                      fulfillmentStatus: "CANCELLED",
                      cancelledAt: new Date(),
                    }
                  : {}),
              }
            : {}),
        },
      });
      if (full) {
        await tx.entitlement.updateMany({
          where: { orderItem: { orderId }, status: "ACTIVE" },
          data: { status: "REVOKED", revokedAt: new Date() },
        });
        const wantsRestock = await tx.refund.count({
          where: { orderId, restock: true, status: "SUCCEEDED" },
        });
        if (wantsRestock > 0) await restockOrder(tx, orderId);
      }
    } else if (paymentStatus === "REFUNDED" && order.reviewReason === "DUPLICATE_PAYMENT") {
      await tx.order.update({ where: { id: orderId }, data: { needsReview: false } });
    }

    await enqueueEmail(tx, {
      template: "refundConfirmation",
      data: { orderId, refundId },
      dedupeKey: `refund-confirmation:${refundId}`,
      recipient: order.customerEmail,
      locale: order.locale,
    });
    return refund;
  });
}
