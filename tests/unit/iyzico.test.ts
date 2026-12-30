import { describe, expect, it, vi } from "vitest";
import { createIyzicoProvider } from "@/lib/payments/iyzico";
import { buildInitializePayload } from "@/lib/payments/iyzico/checkout";
import { createAuthorizationHeader } from "@/lib/payments/iyzico/client";
import {
  isValidRetrieveSignature,
  normalizePrice,
  webhookSignature,
} from "@/lib/payments/iyzico/verification";
import {
  type InvalidNotificationError,
  PaymentProviderError,
  type InitializePaymentInput,
} from "@/lib/payments/types";
import { hmacSha256Hex } from "@/lib/security/hash";

const secret = "sandbox-secret";
const env = {
  IYZICO_API_KEY: "sandbox-key",
  IYZICO_SECRET_KEY: secret,
  IYZICO_BASE_URL: "https://sandbox-api.iyzipay.com",
  IYZICO_DEFAULT_IDENTITY_NUMBER: undefined,
};

const success = {
  status: "success",
  paymentStatus: "SUCCESS",
  paymentId: "22416035",
  currency: "TRY",
  basketId: "basket-1",
  conversationId: "conv-1",
  paidPrice: 50.0,
  price: 10.5,
  token: "tok-1",
  fraudStatus: 1,
  itemTransactions: [{ itemId: "i1", paymentTransactionId: "24", paidPrice: 50 }],
  // Produced with calculateHmacSHA256Signature from the official SDK (iyzipay 2.0.72).
  signature: "724ee46057f3e7e3f85d9eacd75e2841a40ae0eb9a5612ef050bf5c28521b81a",
};

function providerReturning(body: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  return { provider: createIyzicoProvider(env, { fetch }), fetch };
}
const retrieve = { token: "tok-1", conversationId: "conv-1" };

const input: InitializePaymentInput = {
  conversationId: "conv-1",
  basketId: "basket-1",
  amountMinor: 12_345,
  currency: "TRY",
  locale: "tr",
  callbackUrl: "https://shop.example.com/api/payments/iyzico/callback",
  customerId: "customer-1",
  customerIp: "85.34.78.112",
  buyer: {
    firstName: "Deniz",
    lastName: "Yılmaz",
    email: "d@example.test",
    phone: "+905320000000",
  },
  billingAddress: {
    contactName: "Deniz Yılmaz",
    addressLine: "Moda Cad. No: 1",
    city: "İstanbul",
    countryName: "Turkey",
    postalCode: "34710",
  },
  items: [
    { id: "a", name: "Kupa", category: "Mutfak", type: "PHYSICAL", amountMinor: 12_345 },
    { id: "b", name: "Hediye", category: "", type: "DIGITAL", amountMinor: 0 },
  ],
};

describe("iyzico request signing", () => {
  it("matches the header produced by the official SDK", () => {
    expect(
      createAuthorizationHeader(
        { apiKey: "sandbox-key", secretKey: secret },
        "/payment/iyzipos/checkoutform/auth/ecom/detail",
        JSON.stringify({ locale: "tr", conversationId: "123", token: "tok" }),
        "1700000000abcdef",
      ),
    ).toBe(
      "IYZWSv2 YXBpS2V5OnNhbmRib3gta2V5JnJhbmRvbUtleToxNzAwMDAwMDAwYWJjZGVmJnNpZ25hdHVyZTpkOWI1NzU0ZjU0NjM5YzZjZDJiOTU3MTMzMzExNWJhMzAzNWJhMTllNzcwODYzMWY5YWZhMmE1Y2QxZDg5NGRm",
    );
  });

  it("normalises prices the way the documentation describes", () => {
    expect(["50.00", "10.50", "10.510", "10.51050", "100"].map(normalizePrice)).toEqual([
      "50",
      "10.5",
      "10.51",
      "10.5105",
      "100",
    ]);
  });
});

describe("iyzico initialize", () => {
  it("sends decimal strings, skips zero-value lines and omits missing data", () => {
    const payload = buildInitializePayload(input);
    expect(payload.price).toBe("123.45");
    expect(payload.paidPrice).toBe("123.45");
    expect(payload.basketItems).toHaveLength(1);
    expect(payload).not.toHaveProperty("shippingAddress");
    expect(payload.buyer).not.toHaveProperty("identityNumber");
  });

  it("returns the hosted page after checking the signature", async () => {
    const body = {
      status: "success",
      conversationId: "conv-1",
      token: "tok-1",
      paymentPageUrl: "https://sandbox-cpp.iyzipay.com?token=tok-1",
      signature: hmacSha256Hex(secret, "conv-1:tok-1"),
    };
    const { provider } = providerReturning(body);
    await expect(provider.initializePayment(input)).resolves.toMatchObject({ token: "tok-1" });

    const forged = providerReturning({ ...body, token: "other" }).provider;
    await expect(forged.initializePayment(input)).rejects.toThrow("RESPONSE_SIGNATURE_INVALID");
    const elsewhere = providerReturning({
      ...body,
      paymentPageUrl: "https://iyzipay.com.evil.example/pay",
    }).provider;
    await expect(elsewhere.initializePayment(input)).rejects.toThrow("UNEXPECTED_PAYMENT_URL");
  });
});

describe("iyzico retrieve", () => {
  it("accepts a signed success", async () => {
    expect(isValidRetrieveSignature(success, secret)).toBe(true);
    const result = await providerReturning(success).provider.retrievePayment(retrieve);
    expect(result).toMatchObject({
      outcome: "SUCCEEDED",
      risk: "APPROVED",
      paidMinor: 5_000,
      providerPaymentId: "22416035",
    });
  });

  it.each([
    ["amount", { paidPrice: 1 }],
    ["currency", { currency: "USD" }],
    ["basket", { basketId: "basket-2" }],
    ["signature", { signature: "00" }],
    ["missing signature", { signature: undefined }],
  ])("rejects a success with a tampered %s", async (_, change) => {
    const { provider } = providerReturning({ ...success, ...change });
    await expect(provider.retrievePayment(retrieve)).rejects.toThrow("RESPONSE_SIGNATURE_INVALID");
  });

  it("maps review, rejection, failure and unfinished payments", async () => {
    const outcome = async (change: object) =>
      providerReturning({ ...success, ...change }).provider.retrievePayment(retrieve);
    expect(await outcome({ fraudStatus: 0 })).toMatchObject({ risk: "REVIEW" });
    expect(await outcome({ fraudStatus: -1 })).toMatchObject({ risk: "REJECTED" });
    expect(await outcome({ fraudStatus: undefined })).toMatchObject({ risk: null });
    expect(await outcome({ paymentStatus: "FAILURE", errorCode: "10051" })).toMatchObject({
      outcome: "FAILED",
      failureCode: "10051",
    });
    expect(await outcome({ paymentStatus: "INIT_THREEDS" })).toMatchObject({ outcome: "PENDING" });
  });

  it("treats outages as uncertain, never as a failed payment", async () => {
    for (const provider of [
      providerReturning({}, 503).provider,
      createIyzicoProvider(env, { fetch: () => Promise.reject(new Error("timeout")) }),
    ]) {
      const error = await provider.retrievePayment(retrieve).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(PaymentProviderError);
      expect((error as PaymentProviderError).uncertain).toBe(true);
    }
  });
});

describe("iyzico webhook", () => {
  const body = {
    iyziEventType: "CHECKOUT_FORM_AUTH",
    iyziPaymentId: 22416035,
    token: "tok-1",
    paymentConversationId: "conv-1",
    status: "SUCCESS",
    iyziReferenceCode: "ref-1",
  };
  const verify = (payload: object, signature?: string) =>
    createIyzicoProvider(env).verifyNotification({
      rawBody: JSON.stringify(payload),
      headers: new Headers(signature ? { "X-IYZ-SIGNATURE-V3": signature } : {}),
    });
  const signature = webhookSignature(body, secret);

  it("accepts a valid signature", () => {
    expect(verify(body, signature)).toMatchObject({ token: "tok-1", conversationId: "conv-1" });
  });

  it("rejects missing and invalid signatures and changed bodies", () => {
    const reason = (work: () => unknown) => {
      try {
        work();
      } catch (error) {
        return (error as InvalidNotificationError).reason;
      }
    };
    expect(reason(() => verify(body))).toBe("SIGNATURE_MISSING");
    expect(reason(() => verify(body, "abc"))).toBe("SIGNATURE_INVALID");
    expect(reason(() => verify({ ...body, status: "FAILURE" }, signature))).toBe(
      "SIGNATURE_INVALID",
    );
    expect(reason(() => verify({ hello: 1 }, signature))).toBe("MALFORMED");
  });

  it("gives a replay with a new reference code the same event key", () => {
    const again = verify({ ...body, iyziReferenceCode: "ref-2" }, signature);
    expect(again.eventKey).toBe(verify(body, signature).eventKey);
  });
});

describe("iyzico refund", () => {
  const refund = {
    refundId: "refund-1",
    providerPaymentId: "22416035",
    amountMinor: 500,
    currency: "TRY",
    ip: "127.0.0.1",
  };
  const body = {
    status: "success",
    paymentId: "22416035",
    price: 5,
    currency: "TRY",
    conversationId: "refund-1",
    refundHostReference: "host-1",
    signature: hmacSha256Hex(secret, "22416035:5:TRY:refund-1"),
  };

  it("reports success, definite failure and uncertainty differently", async () => {
    await expect(providerReturning(body).provider.refundPayment(refund)).resolves.toEqual({
      outcome: "SUCCEEDED",
      providerRefundId: "host-1",
    });
    await expect(
      providerReturning({ status: "failure", errorCode: "5093" }).provider.refundPayment(refund),
    ).resolves.toEqual({ outcome: "FAILED", failureCode: "5093" });
    await expect(
      providerReturning({ ...body, signature: "x" }).provider.refundPayment(refund),
    ).rejects.toMatchObject({ uncertain: true });
  });
});
