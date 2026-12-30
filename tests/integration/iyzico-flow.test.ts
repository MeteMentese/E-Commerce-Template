import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handlePaymentCallback } from "@/features/payments/callback";
import { handlePaymentWebhook } from "@/features/payments/webhooks";
import { refundPayment } from "@/features/payments/refunds";
import { resetEnvCache } from "@/lib/env";
import { webhookSignature } from "@/lib/payments/iyzico/verification";
import { hmacSha256Hex } from "@/lib/security/hash";
import { createProduct, createUser, getOrder, placeOrder, resetDatabase } from "../setup/factories";

/**
 * The whole flow through the iyzico provider, against a stand-in for iyzico's
 * API that signs its answers. This proves our side of the contract. It is not a
 * test against iyzico itself, which needs sandbox credentials.
 */
const secret = "sandbox-secret";
const original = { ...process.env };
let initialized: Record<string, never> | null = null;
let paid: Record<string, unknown> = {};

beforeEach(async () => {
  Object.assign(process.env, {
    PAYMENT_PROVIDER: "iyzico",
    IYZICO_API_KEY: "sandbox-key",
    IYZICO_SECRET_KEY: secret,
    IYZICO_BASE_URL: "https://sandbox-api.iyzipay.com",
    IYZICO_DEFAULT_IDENTITY_NUMBER: "11111111111",
  });
  resetEnvCache();
  await resetDatabase();
  paid = {};
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const answer = (data: Record<string, unknown>, signed: unknown[]) =>
      Response.json({ ...data, signature: hmacSha256Hex(secret, signed.join(":")) });
    if (url.pathname.includes("/initialize/")) {
      initialized = body;
      const token = `iyz-${body.conversationId}`;
      return answer(
        {
          status: "success",
          conversationId: body.conversationId,
          token,
          paymentPageUrl: `https://sandbox-cpp.iyzipay.com/?token=${token}`,
        },
        [body.conversationId, token],
      );
    }
    if (url.pathname.endsWith("/detail")) {
      const request = initialized as unknown as Record<string, string>;
      const data = {
        status: "success",
        paymentStatus: "SUCCESS",
        fraudStatus: 1,
        paymentId: "9001",
        currency: "TRY",
        basketId: request.basketId,
        conversationId: request.conversationId,
        paidPrice: Number(request.paidPrice),
        price: Number(request.price),
        token: body.token,
        itemTransactions: [],
        ...paid,
      };
      return answer(data, [
        data.paymentStatus,
        data.paymentId,
        data.currency,
        data.basketId,
        data.conversationId,
        data.paidPrice,
        data.price,
        data.token,
      ]);
    }
    const price = Number(body.price);
    return answer(
      {
        status: "success",
        paymentId: body.paymentId,
        price,
        currency: body.currency,
        conversationId: body.conversationId,
      },
      [body.paymentId, price, body.currency, body.conversationId],
    );
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
  Object.assign(process.env, original);
  resetEnvCache();
});

async function order() {
  const user = await createUser();
  const product = await createProduct({ priceMinor: 12_990 });
  return placeOrder(user, [{ productId: product.id, quantity: 3 }]);
}

describe("iyzico flow", () => {
  it("sends a basket that adds up, settles on callback and refunds", async () => {
    const placed = await order();
    const request = initialized as unknown as {
      price: string;
      callbackUrl: string;
      basketItems: { price: string }[];
    };
    const sum = request.basketItems.reduce((t, i) => t + Math.round(Number(i.price) * 100), 0);
    expect(sum).toBe(placed.payment.amountMinor);
    expect(request.callbackUrl).toBe("http://localhost:3000/api/payments/iyzico/callback");

    expect(await handlePaymentCallback("iyzico", placed.token)).toBe(
      `/checkout/success?order=${placed.orderId}`,
    );
    expect(await getOrder(placed.orderId)).toMatchObject({ status: "CONFIRMED" });

    const admin = await createUser("ADMIN");
    await refundPayment(
      admin,
      {
        paymentId: placed.payment.id,
        amountMinor: 1_050,
        reason: "",
        restock: false,
        idempotencyKey: crypto.randomUUID(),
      },
      "127.0.0.1",
    );
    expect((await getOrder(placed.orderId)).paymentStatus).toBe("PARTIALLY_REFUNDED");
  });

  it("does not confirm a correctly signed payment of the wrong amount", async () => {
    const placed = await order();
    paid = { paidPrice: 1 };
    await handlePaymentCallback("iyzico", placed.token);
    expect(await getOrder(placed.orderId)).toMatchObject({
      status: "PENDING",
      reviewReason: "PAYMENT_MISMATCH",
    });
  });

  it("settles from a signed webhook alone, without the customer's browser", async () => {
    const placed = await order();
    const body = {
      iyziEventType: "CHECKOUT_FORM_AUTH",
      iyziPaymentId: 9001,
      token: placed.token,
      paymentConversationId: placed.payment.id,
      status: "SUCCESS",
    };
    const headers = new Headers({ "x-iyz-signature-v3": webhookSignature(body, secret) });
    const request = { rawBody: JSON.stringify(body), headers };
    expect(await handlePaymentWebhook("iyzico", request)).toBe("PROCESSED");
    expect(await handlePaymentWebhook("iyzico", request)).toBe("DUPLICATE");
    expect((await getOrder(placed.orderId)).status).toBe("CONFIRMED");
  });
});
