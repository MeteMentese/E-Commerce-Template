import "server-only";
import { after } from "next/server";
import { handlePaymentCallback } from "@/features/payments/callback";
import { handlePaymentWebhook } from "@/features/payments/webhooks";
import { flushEmailsSafely } from "@/lib/email/send";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/security/logger";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import { clientIpFrom, readLimitedBody } from "@/lib/security/request";
import { jsonResponse } from "@/lib/utils/http";
import { AppError } from "@/lib/utils/errors";
import { InvalidNotificationError, type PaymentProviderName } from "./types";

/**
 * Browser return from the hosted page. It is a cross-site form POST, so there
 * is no Origin or session check: the token is only used to look the payment up
 * at the provider. 303 makes the browser continue with GET.
 */
export async function paymentCallbackResponse(provider: PaymentProviderName, request: Request) {
  const redirectTo = (path: string) =>
    new Response(null, {
      status: 303,
      headers: { Location: `${getEnv().APP_URL}${path}`, "Cache-Control": "no-store" },
    });
  try {
    if (!(await consumeRateLimit("paymentCallback", `ip:${clientIpFrom(request.headers)}`))) {
      // Webhooks or reconciliation still settle the payment.
      return redirectTo("/account/orders");
    }
    const form = new URLSearchParams(await readLimitedBody(request, 16 * 1024));
    const path = await handlePaymentCallback(provider, form.get("token"));
    after(flushEmailsSafely);
    return redirectTo(path);
  } catch (error) {
    logger.error("payment.callback_error", { provider, error });
    return redirectTo("/account/orders");
  }
}

/** Server-to-server notification. Anything but 2xx makes the provider retry. */
export async function paymentWebhookResponse(provider: PaymentProviderName, request: Request) {
  try {
    if (!(await consumeRateLimit("webhook", `ip:${clientIpFrom(request.headers)}`))) {
      return jsonResponse({ ok: false }, 429);
    }
    const rawBody = await readLimitedBody(request, 32 * 1024);
    const outcome = await handlePaymentWebhook(provider, { rawBody, headers: request.headers });
    after(flushEmailsSafely);
    return outcome === "RETRY" ? jsonResponse({ ok: false }, 503) : jsonResponse({ ok: true });
  } catch (error) {
    if (error instanceof InvalidNotificationError) {
      logger.warn("webhook.rejected", { provider, reason: error.reason });
      return jsonResponse({ ok: false }, error.reason === "MALFORMED" ? 400 : 401);
    }
    if (error instanceof AppError) return jsonResponse({ ok: false }, 400);
    logger.error("webhook.error", { provider, error });
    return jsonResponse({ ok: false }, 500);
  }
}
