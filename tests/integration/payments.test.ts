import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEnv } from "@/lib/env";
import { getCartForUser } from "@/features/cart/service";
import { handlePaymentCallback } from "@/features/payments/callback";
import { refundPayment, resolveUncertainRefund } from "@/features/payments/refunds";
import { applyPaymentResult, settlePayment } from "@/features/payments/settlement";
import { handlePaymentWebhook } from "@/features/payments/webhooks";
import { getDb } from "@/lib/database/client";
import { flushEmails } from "@/lib/email/send";
import {
  createMockProvider,
  MOCK_SIGNATURE_HEADER,
  signMockNotification,
} from "@/lib/payments/mock/provider";
import * as providers from "@/lib/payments/provider";
import { PaymentProviderError, type PaymentResult } from "@/lib/payments/types";
import {
  createProduct,
  createUser,
  getOrder,
  payOrder,
  placeOrder,
  resetDatabase,
  stockOf,
} from "../setup/factories";

beforeEach(async () => {
  vi.restoreAllMocks();
  await resetDatabase();
});

async function pendingOrder(options: { quantity?: number; digital?: boolean } = {}) {
  const user = await createUser();
  const product = await createProduct(
    options.digital ? { type: "DIGITAL", digitalFileKey: "guide.pdf" } : {},
  );
  const placed = await placeOrder(user, [
    { productId: product.id, quantity: options.quantity ?? 1 },
  ]);
  return { user, product, ...placed };
}

const resultFor = (order: Awaited<ReturnType<typeof pendingOrder>>): PaymentResult => ({
  outcome: "SUCCEEDED",
  risk: "APPROVED",
  token: order.token,
  conversationId: order.payment.id,
  basketId: order.orderId,
  providerPaymentId: `pay_${randomUUID()}`,
  paidMinor: order.payment.amountMinor,
  currency: "TRY",
  failureCode: null,
  items: [],
});

function notification(token: string, conversationId: string, id: string = randomUUID()) {
  const rawBody = JSON.stringify({ id, token, conversationId });
  return {
    rawBody,
    headers: new Headers({ [MOCK_SIGNATURE_HEADER]: signMockNotification(getEnv(), rawBody) }),
  };
}

describe("settlement", () => {
  it("confirms a verified payment and clears the cart", async () => {
    const order = await pendingOrder({ quantity: 2 });
    await payOrder(order.token);
    expect(await settlePayment(order.payment.id)).toBe("PAID");
    const saved = await getOrder(order.orderId);
    expect(saved).toMatchObject({ status: "CONFIRMED", paymentStatus: "SUCCEEDED" });
    expect(saved.reservations[0]?.status).toBe("COMMITTED");
    expect(await stockOf(order.product.id)).toBe(8);
    expect((await getCartForUser(order.user.id)).lines).toHaveLength(0);
  });

  it("does nothing while the customer has not paid", async () => {
    const order = await pendingOrder();
    expect(await settlePayment(order.payment.id)).toBe("PENDING");
    expect((await getOrder(order.orderId)).status).toBe("PENDING");
  });

  it.each<[string, Partial<PaymentResult>]>([
    ["a lower amount", { paidMinor: 1 }],
    ["a missing amount", { paidMinor: null }],
    ["another currency", { currency: "USD" }],
    ["another order", { basketId: randomUUID() }],
    ["another payment attempt", { conversationId: randomUUID() }],
    ["another token", { token: "other" }],
    ["no provider reference", { providerPaymentId: null }],
  ])("refuses a success with %s", async (_, change) => {
    const order = await pendingOrder();
    const state = await applyPaymentResult(order.payment.id, { ...resultFor(order), ...change });
    expect(state).toBe("MISMATCH");
    const saved = await getOrder(order.orderId);
    expect(saved).toMatchObject({
      status: "PENDING",
      paymentStatus: "PENDING",
      needsReview: true,
      reviewReason: "PAYMENT_MISMATCH",
    });
    expect(saved.payments[0]?.status).not.toBe("SUCCEEDED");
  });

  it("refuses to complete one order with another order's payment", async () => {
    const paid = await pendingOrder();
    const unpaid = await pendingOrder();
    const paidResult = resultFor(paid);
    expect(await applyPaymentResult(paid.payment.id, paidResult)).toBe("PAID");
    expect(await applyPaymentResult(unpaid.payment.id, paidResult)).toBe("MISMATCH");
    expect(
      await applyPaymentResult(unpaid.payment.id, {
        ...resultFor(unpaid),
        providerPaymentId: paidResult.providerPaymentId,
      }),
    ).toBe("MISMATCH");
    expect((await getOrder(unpaid.orderId)).status).toBe("PENDING");
  });

  it("releases stock when the payment fails", async () => {
    const order = await pendingOrder({ quantity: 3 });
    await payOrder(order.token, "FAILURE");
    expect(await handlePaymentCallback("mock", order.token)).toBe(
      `/checkout/failure?order=${order.orderId}`,
    );
    expect(await getOrder(order.orderId)).toMatchObject({
      status: "CANCELLED",
      paymentStatus: "FAILED",
    });
    expect(await stockOf(order.product.id)).toBe(10);
    expect((await getCartForUser(order.user.id)).lines).toHaveLength(1);
  });

  it("holds an order under fraud review and fulfils it only once approved", async () => {
    const order = await pendingOrder({ digital: true });
    await payOrder(order.token, "REVIEW");
    expect(await settlePayment(order.payment.id)).toBe("REVIEW");
    expect((await getOrder(order.orderId)).status).toBe("PENDING");
    expect(await getDb().entitlement.count()).toBe(0);
    await payOrder(order.token, "SUCCESS");
    expect(await settlePayment(order.payment.id)).toBe("PAID");
    expect(await getDb().entitlement.count()).toBe(1);
  });

  it("cancels an order whose payment the provider rejects as fraud", async () => {
    const order = await pendingOrder();
    await payOrder(order.token, "REVIEW_REJECTED");
    expect(await settlePayment(order.payment.id)).toBe("FAILED");
    expect((await getOrder(order.orderId)).status).toBe("CANCELLED");
  });

  it("handles a success that arrives after a failure", async () => {
    const order = await pendingOrder();
    await payOrder(order.token, "FAILURE");
    await settlePayment(order.payment.id);
    await payOrder(order.token, "SUCCESS");
    expect(await settlePayment(order.payment.id)).toBe("PAID");
    expect((await getOrder(order.orderId)).status).toBe("CONFIRMED");
    expect(await stockOf(order.product.id)).toBe(9);
    // An old failure read before the success must not undo it.
    await applyPaymentResult(order.payment.id, { ...resultFor(order), outcome: "FAILED" });
    expect((await getOrder(order.orderId)).status).toBe("CONFIRMED");
  });

  it("flags a late payment for a refund when the stock is gone", async () => {
    const order = await pendingOrder();
    await payOrder(order.token, "FAILURE");
    await settlePayment(order.payment.id);
    await getDb().product.update({ where: { id: order.product.id }, data: { stock: 0 } });
    await payOrder(order.token, "SUCCESS");
    await settlePayment(order.payment.id);
    expect(await getOrder(order.orderId)).toMatchObject({
      status: "CANCELLED",
      paymentStatus: "SUCCEEDED",
      confirmedAt: null,
      needsReview: true,
      reviewReason: "LATE_PAYMENT_OUT_OF_STOCK",
    });
    expect(await stockOf(order.product.id)).toBe(0);
  });
});

describe("duplicate triggers", () => {
  it("processes parallel callbacks and webhooks exactly once", async () => {
    const order = await pendingOrder({ digital: true });
    await payOrder(order.token);
    await Promise.all([
      ...Array.from({ length: 4 }, () => handlePaymentCallback("mock", order.token)),
      ...Array.from({ length: 4 }, () =>
        handlePaymentWebhook("mock", notification(order.token, order.payment.id)),
      ),
    ]);
    expect(await getDb().entitlement.count()).toBe(1);
    expect(await getDb().emailMessage.count({ where: { template: "orderConfirmation" } })).toBe(1);
    expect(await getDb().emailMessage.count({ where: { template: "paymentConfirmation" } })).toBe(
      1,
    );
    expect(await getDb().auditLog.count({ where: { action: "order.confirmed" } })).toBe(1);
  });

  it("stores a repeated webhook once and does no work the second time", async () => {
    const order = await pendingOrder();
    await payOrder(order.token);
    const request = notification(order.token, order.payment.id, "event-1");
    expect(await handlePaymentWebhook("mock", request)).toBe("PROCESSED");
    expect(await handlePaymentWebhook("mock", request)).toBe("DUPLICATE");
    expect(await getDb().webhookEvent.findMany()).toMatchObject([
      { status: "PROCESSED", attempts: 2 },
    ]);
  });

  it("sends each email once even when several workers flush the queue", async () => {
    const order = await pendingOrder();
    await payOrder(order.token);
    await settlePayment(order.payment.id);
    const sent = await Promise.all([flushEmails(), flushEmails(), flushEmails()]);
    expect(sent.reduce((a, b) => a + b, 0)).toBe(2);
    expect(await getDb().emailMessage.count({ where: { status: "SENT", attempts: 1 } })).toBe(2);
  });
});

describe("webhook authentication", () => {
  it("rejects unsigned and forged notifications without storing them", async () => {
    const order = await pendingOrder();
    await payOrder(order.token);
    const { rawBody } = notification(order.token, order.payment.id);
    await expect(
      handlePaymentWebhook("mock", { rawBody, headers: new Headers() }),
    ).rejects.toMatchObject({ reason: "SIGNATURE_MISSING" });
    await expect(
      handlePaymentWebhook("mock", {
        rawBody,
        headers: new Headers({ [MOCK_SIGNATURE_HEADER]: "0".repeat(64) }),
      }),
    ).rejects.toMatchObject({ reason: "SIGNATURE_INVALID" });
    expect(await getDb().webhookEvent.count()).toBe(0);
    expect((await getOrder(order.orderId)).status).toBe("PENDING");
  });

  it("ignores a token that belongs to a different attempt", async () => {
    const a = await pendingOrder();
    const b = await pendingOrder();
    expect(await handlePaymentWebhook("mock", notification(a.token, b.payment.id))).toBe("IGNORED");
    expect(await handlePaymentWebhook("mock", notification("nope", a.payment.id))).toBe("IGNORED");
  });

  it("asks for a retry when the provider cannot be reached, then recovers", async () => {
    const order = await pendingOrder();
    await payOrder(order.token);
    const real = createMockProvider(getEnv());
    const spy = vi.spyOn(providers, "getPaymentProvider").mockReturnValue({
      ...real,
      retrievePayment: () => Promise.reject(new PaymentProviderError("NETWORK", true)),
    });
    const request = notification(order.token, order.payment.id);
    expect(await handlePaymentWebhook("mock", request)).toBe("RETRY");
    expect(await handlePaymentCallback("mock", order.token)).toBe(
      `/checkout/success?order=${order.orderId}`,
    );
    expect((await getOrder(order.orderId)).status).toBe("PENDING");
    spy.mockRestore();
    expect(await handlePaymentWebhook("mock", request)).toBe("PROCESSED");
    expect((await getOrder(order.orderId)).status).toBe("CONFIRMED");
  });

  it("reveals nothing for unknown callback tokens", async () => {
    expect(await handlePaymentCallback("mock", "unknown")).toBe("/checkout/failure");
    expect(await handlePaymentCallback("mock", null)).toBe("/checkout/failure");
  });
});

describe("refunds", () => {
  async function paidOrder(options: { digital?: boolean; quantity?: number } = {}) {
    const order = await pendingOrder(options);
    await payOrder(order.token);
    await settlePayment(order.payment.id);
    return { ...order, admin: await createUser("ADMIN") };
  }
  const request = (paymentId: string, amountMinor: number, extra: object = {}) => ({
    paymentId,
    amountMinor,
    reason: "test",
    restock: false,
    idempotencyKey: randomUUID(),
    ...extra,
  });

  it("only lets administrators refund", async () => {
    const order = await paidOrder();
    await expect(refundPayment(order.user, request(order.payment.id, 100), "")).rejects.toThrow(
      "FORBIDDEN",
    );
    expect(await getDb().refund.count()).toBe(0);
  });

  it("supports partial refunds up to the paid amount", async () => {
    const order = await paidOrder({ digital: true });
    const { amountMinor } = order.payment;
    await refundPayment(order.admin, request(order.payment.id, 1_000), "");
    expect((await getOrder(order.orderId)).paymentStatus).toBe("PARTIALLY_REFUNDED");
    expect((await getDb().entitlement.findFirstOrThrow()).status).toBe("ACTIVE");
    for (const invalid of [amountMinor, 0, -5, 1.5]) {
      await expect(
        refundPayment(order.admin, request(order.payment.id, invalid), ""),
      ).rejects.toThrow("REFUND_AMOUNT_INVALID");
    }
    await refundPayment(order.admin, request(order.payment.id, amountMinor - 1_000), "");
    expect((await getOrder(order.orderId)).paymentStatus).toBe("REFUNDED");
    expect((await getDb().entitlement.findFirstOrThrow()).status).toBe("REVOKED");
    await expect(refundPayment(order.admin, request(order.payment.id, 1), "")).rejects.toThrow(
      "REFUND_NOT_ALLOWED",
    );
  });

  it("prevents duplicate and overlapping refunds", async () => {
    const order = await paidOrder();
    const full = order.payment.amountMinor;
    const same = request(order.payment.id, 500);
    await Promise.allSettled([
      refundPayment(order.admin, same, ""),
      refundPayment(order.admin, same, ""),
    ]);
    expect(await getDb().refund.count()).toBe(1);
    const results = await Promise.allSettled(
      Array.from({ length: 3 }, () =>
        refundPayment(order.admin, request(order.payment.id, full - 500), ""),
      ),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await getOrder(order.orderId)).payments[0]?.refundedMinor).toBe(full);
  });

  it("restocks only when asked and records an audit trail", async () => {
    const order = await paidOrder({ quantity: 2 });
    await refundPayment(
      order.admin,
      request(order.payment.id, order.payment.amountMinor, { restock: true }),
      "",
    );
    expect(await stockOf(order.product.id)).toBe(10);
    expect(await getOrder(order.orderId)).toMatchObject({ status: "CANCELLED" });
    const actions = (await getDb().auditLog.findMany({ where: { entityType: "refund" } })).map(
      (entry) => [entry.action, entry.actorId],
    );
    expect(actions).toEqual([
      ["refund.requested", order.admin.id],
      ["refund.succeeded", order.admin.id],
    ]);
  });

  it("blocks further refunds while one has an unknown outcome", async () => {
    const order = await paidOrder();
    const real = createMockProvider(getEnv());
    const spy = vi.spyOn(providers, "getPaymentProvider").mockReturnValue({
      ...real,
      refundPayment: () => Promise.reject(new PaymentProviderError("NETWORK", true)),
    });
    const full = order.payment.amountMinor;
    await expect(refundPayment(order.admin, request(order.payment.id, full), "")).rejects.toThrow(
      "REFUND_UNCERTAIN",
    );
    spy.mockRestore();
    await expect(refundPayment(order.admin, request(order.payment.id, full), "")).rejects.toThrow(
      "REFUND_AMOUNT_INVALID",
    );
    const refund = await getDb().refund.findFirstOrThrow();
    expect(refund.status).toBe("UNKNOWN");
    await resolveUncertainRefund(order.admin, refund.id, "FAILED");
    await refundPayment(order.admin, request(order.payment.id, full), "");
    expect((await getOrder(order.orderId)).paymentStatus).toBe("REFUNDED");
  });
});
