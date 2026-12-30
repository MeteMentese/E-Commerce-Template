import "server-only";
import { getDb } from "@/lib/database/client";
import { getPaymentProvider } from "@/lib/payments/provider";
import { PaymentProviderError, type PaymentProviderName } from "@/lib/payments/types";
import { logger } from "@/lib/security/logger";
import { safeCode } from "@/lib/payments/iyzico/client";
import { settlePayment } from "./settlement";

export type WebhookOutcome = "PROCESSED" | "DUPLICATE" | "IGNORED" | "RETRY";

/**
 * Handles an authenticated server-to-server notification. Throws
 * InvalidNotificationError when authentication fails. RETRY asks the caller to
 * answer with a non-2xx status so the provider sends it again.
 */
export async function handlePaymentWebhook(
  providerName: PaymentProviderName,
  request: { rawBody: string; headers: Headers },
): Promise<WebhookOutcome> {
  const notification = getPaymentProvider(providerName).verifyNotification(request);
  const db = getDb();

  const payment = notification.token
    ? await db.payment.findUnique({
        where: {
          provider_providerToken: { provider: providerName, providerToken: notification.token },
        },
      })
    : null;
  const matches = payment !== null && payment.id === notification.conversationId;

  const key = { provider: providerName, eventKey: notification.eventKey };
  await db.webhookEvent.createMany({
    data: [
      {
        ...key,
        eventType: notification.eventType,
        payload: notification.payload,
        paymentId: matches ? payment.id : null,
      },
    ],
    skipDuplicates: true,
  });
  const event = await db.webhookEvent.update({
    where: { provider_eventKey: key },
    data: { attempts: { increment: 1 } },
  });
  if (event.status === "PROCESSED" || event.status === "IGNORED") return "DUPLICATE";

  const finish = (status: "PROCESSED" | "IGNORED" | "FAILED", error: string | null = null) =>
    db.webhookEvent.update({
      where: { id: event.id },
      data: { status, error, processedAt: status === "FAILED" ? null : new Date() },
    });

  if (!matches) {
    logger.warn("webhook.unknown_payment", { provider: providerName, eventId: event.id });
    await finish("IGNORED", "UNKNOWN_PAYMENT");
    return "IGNORED";
  }

  try {
    const state = await settlePayment(payment.id);
    // A notification can arrive before the result is readable; ask for another.
    if (state === "PENDING" && notification.final) {
      await finish("FAILED", "RESULT_PENDING");
      return "RETRY";
    }
    await finish("PROCESSED");
    return "PROCESSED";
  } catch (error) {
    logger.error("webhook.failed", { eventId: event.id, error });
    await finish(
      "FAILED",
      error instanceof PaymentProviderError ? safeCode(error.code, "PROVIDER") : "INTERNAL",
    );
    return "RETRY";
  }
}
