import "server-only";
import { getDb } from "@/lib/database/client";
import type { PaymentProviderName } from "@/lib/payments/types";
import { logger } from "@/lib/security/logger";
import { settlePayment } from "./settlement";

/**
 * The customer's browser returns from the hosted payment page. The request
 * carries only a token and usually no session cookie, so it is treated as a
 * hint: the result is read from the provider, and the returned path merely
 * points at a page that shows the order's real state to its owner.
 */
export async function handlePaymentCallback(
  provider: PaymentProviderName,
  token: string | null,
): Promise<string> {
  if (!token || token.length > 128) return "/checkout/failure";
  const payment = await getDb().payment.findUnique({
    where: { provider_providerToken: { provider, providerToken: token } },
    select: { id: true, orderId: true },
  });
  if (!payment) return "/checkout/failure";
  try {
    const state = await settlePayment(payment.id);
    if (state === "FAILED") return `/checkout/failure?order=${payment.orderId}`;
  } catch (error) {
    // The order stays pending. The success page keeps checking, and webhooks
    // or reconciliation settle it.
    logger.error("payment.callback_failed", { paymentId: payment.id, error });
  }
  return `/checkout/success?order=${payment.orderId}`;
}
