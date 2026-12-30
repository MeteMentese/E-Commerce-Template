import { z } from "zod";
import { hmacSha256Hex, safeEqual, sha256 } from "@/lib/security/hash";
import { InvalidNotificationError, type PaymentNotification } from "../types";
import type { IyzicoResponse } from "./client";

/**
 * Response signatures.
 * https://docs.iyzico.com/en/advanced/response-signature-validation
 *
 * HMAC-SHA256 (hex) over the listed values joined with ":", keyed with the
 * secret key. Price values are used without trailing zeros.
 */
export function normalizePrice(value: unknown): string {
  const text = String(value);
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

function hasValidSignature(response: IyzicoResponse, values: unknown[], secretKey: string) {
  if (typeof response.signature !== "string") return false;
  const expected = hmacSha256Hex(secretKey, values.map((v) => String(v ?? "")).join(":"));
  return safeEqual(expected, response.signature.toLowerCase());
}

export function isValidInitializeSignature(r: IyzicoResponse, secretKey: string) {
  return hasValidSignature(r, [r.conversationId, r.token], secretKey);
}

export function isValidRetrieveSignature(r: IyzicoResponse, secretKey: string) {
  return hasValidSignature(
    r,
    [
      r.paymentStatus,
      r.paymentId,
      r.currency,
      r.basketId,
      r.conversationId,
      normalizePrice(r.paidPrice),
      normalizePrice(r.price),
      r.token,
    ],
    secretKey,
  );
}

export function isValidRefundSignature(r: IyzicoResponse, secretKey: string) {
  return hasValidSignature(
    r,
    [r.paymentId, normalizePrice(r.price), r.currency, r.conversationId],
    secretKey,
  );
}

/**
 * Webhook (hosted payment page format).
 * https://docs.iyzico.com/en/advanced/webhook
 *
 * X-IYZ-SIGNATURE-V3 = hex HMAC-SHA256, keyed with the secret key, over
 * secretKey + iyziEventType + iyziPaymentId + token + paymentConversationId + status.
 *
 * The documentation gives the order but does not mention a separator, so the
 * values are concatenated directly. This has NOT been confirmed against a real
 * notification; docs/iyzico-setup.md explains how to check it. A wrong
 * assumption fails closed: the notification is rejected and the payment is
 * still settled by the callback and by reconciliation.
 *
 * iyzico only sends this header after enabling it for your merchant account.
 */
const webhookSchema = z.object({
  iyziEventType: z.string().min(1).max(64),
  iyziPaymentId: z.union([z.string().max(64), z.number()]),
  token: z.string().min(1).max(128),
  paymentConversationId: z.string().min(1).max(128),
  status: z.string().min(1).max(64),
  iyziReferenceCode: z.string().max(128).optional(),
  iyziEventTime: z.union([z.string().max(32), z.number()]).optional(),
});

export function webhookSignature(
  body: Pick<
    z.infer<typeof webhookSchema>,
    "iyziEventType" | "iyziPaymentId" | "token" | "paymentConversationId" | "status"
  >,
  secretKey: string,
): string {
  return hmacSha256Hex(
    secretKey,
    secretKey +
      body.iyziEventType +
      String(body.iyziPaymentId) +
      body.token +
      body.paymentConversationId +
      body.status,
  );
}

export function verifyWebhook(
  input: { rawBody: string; headers: Headers },
  secretKey: string,
): PaymentNotification {
  const signature = input.headers.get("x-iyz-signature-v3");
  if (!signature) throw new InvalidNotificationError("SIGNATURE_MISSING");

  let json: unknown;
  try {
    json = JSON.parse(input.rawBody);
  } catch {
    throw new InvalidNotificationError("MALFORMED");
  }
  const parsed = webhookSchema.safeParse(json);
  if (!parsed.success) throw new InvalidNotificationError("MALFORMED");
  const body = parsed.data;

  if (!safeEqual(webhookSignature(body, secretKey), signature.trim().toLowerCase())) {
    throw new InvalidNotificationError("SIGNATURE_INVALID");
  }

  return {
    // Built from signed values only. iyziReferenceCode is not part of the
    // signature, so relying on it would let a replay look like a new event.
    eventKey: sha256([body.iyziEventType, body.iyziPaymentId, body.token, body.status].join("|")),
    eventType: body.iyziEventType,
    token: body.token,
    conversationId: body.paymentConversationId,
    final: body.status === "SUCCESS" || body.status === "FAILURE",
    payload: {
      eventType: body.iyziEventType,
      status: body.status,
      paymentId: String(body.iyziPaymentId),
      referenceCode: body.iyziReferenceCode ?? null,
      eventTime: body.iyziEventTime === undefined ? null : String(body.iyziEventTime),
    },
  };
}
