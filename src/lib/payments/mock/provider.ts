import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/database/client";
import { parseEnv, type Env } from "@/lib/env";
import { hmacSha256Hex, safeEqual, sha256 } from "@/lib/security/hash";
import { InvalidNotificationError, PaymentProviderError, type PaymentProvider } from "../types";

export const MOCK_OUTCOMES = ["SUCCESS", "FAILURE", "REVIEW", "REVIEW_REJECTED"] as const;
export type MockOutcome = (typeof MOCK_OUTCOMES)[number];

export const MOCK_SIGNATURE_HEADER = "x-mock-signature";

/** Second line of defence: every mock entry point calls this. */
export function assertMockPaymentsAllowed(env: Env) {
  if (
    env.PAYMENT_PROVIDER !== "mock" ||
    env.ALLOW_MOCK_SERVICES !== "true" ||
    env.APP_MODE !== "development" ||
    process.env.NODE_ENV === "production"
  ) {
    throw new Error("Mock payments are disabled");
  }
  parseEnv(process.env);
}

const notificationSchema = z.object({
  id: z.string().min(1).max(100),
  token: z.string().min(1).max(100),
  conversationId: z.string().min(1).max(100),
});

export function signMockNotification(env: Env, rawBody: string) {
  return hmacSha256Hex(env.HASH_SECRET, `mock-webhook:${rawBody}`);
}

export async function setMockOutcome(token: string, outcome: MockOutcome) {
  await getDb().mockPaymentSession.update({ where: { token }, data: { outcome } });
}

/**
 * Simulated provider. It stores its own state and is read back through the same
 * interface as iyzico, so the settlement code cannot tell the difference.
 */
export function createMockProvider(env: Env): PaymentProvider {
  assertMockPaymentsAllowed(env);
  return {
    name: "mock",
    requiresIdentityNumber: false,

    async initializePayment(input) {
      const sum = input.items.reduce((total, item) => total + item.amountMinor, 0);
      if (sum !== input.amountMinor) throw new PaymentProviderError("BASKET_TOTAL_MISMATCH");
      const token = `mock_${randomUUID()}`;
      await getDb().mockPaymentSession.create({
        data: {
          token,
          conversationId: input.conversationId,
          basketId: input.basketId,
          amountMinor: input.amountMinor,
          currency: input.currency,
        },
      });
      return { token, paymentPageUrl: `${env.APP_URL}/dev/mock-payment?token=${token}` };
    },

    async retrievePayment({ token }) {
      const session = await getDb().mockPaymentSession.findUnique({ where: { token } });
      if (!session) throw new PaymentProviderError("NOT_FOUND");
      const paid = session.outcome === "SUCCESS" || session.outcome.startsWith("REVIEW");
      return {
        outcome: paid ? "SUCCEEDED" : session.outcome === "FAILURE" ? "FAILED" : "PENDING",
        risk:
          session.outcome === "SUCCESS"
            ? "APPROVED"
            : session.outcome === "REVIEW"
              ? "REVIEW"
              : session.outcome === "REVIEW_REJECTED"
                ? "REJECTED"
                : null,
        token,
        conversationId: session.conversationId,
        basketId: session.basketId,
        providerPaymentId: paid ? `mockpay_${sha256(token).slice(0, 16)}` : null,
        paidMinor: paid ? session.amountMinor : null,
        currency: session.currency,
        failureCode: session.outcome === "FAILURE" ? "MOCK_DECLINED" : null,
        items: [],
      };
    },

    verifyNotification({ rawBody, headers }) {
      const signature = headers.get(MOCK_SIGNATURE_HEADER);
      if (!signature) throw new InvalidNotificationError("SIGNATURE_MISSING");
      if (!safeEqual(signMockNotification(env, rawBody), signature)) {
        throw new InvalidNotificationError("SIGNATURE_INVALID");
      }
      const parsed = notificationSchema.safeParse(JSON.parse(rawBody));
      if (!parsed.success) throw new InvalidNotificationError("MALFORMED");
      return {
        eventKey: parsed.data.id,
        eventType: "MOCK_PAYMENT",
        token: parsed.data.token,
        conversationId: parsed.data.conversationId,
        final: true,
        payload: { id: parsed.data.id },
      };
    },

    async refundPayment({ refundId }) {
      return { outcome: "SUCCEEDED", providerRefundId: `mockrefund_${refundId}` };
    },
  };
}
