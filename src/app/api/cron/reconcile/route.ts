import { reconcilePayments } from "@/features/payments/reconcile";
import { flushEmails } from "@/lib/email/send";
import { getEnv } from "@/lib/env";
import { safeEqual } from "@/lib/security/hash";
import { deleteExpiredRateLimits } from "@/lib/security/rate-limit";
import { errorResponse, jsonResponse } from "@/lib/utils/http";

export const maxDuration = 60;

/** Scheduled maintenance. Vercel Cron sends `Authorization: Bearer CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = getEnv().CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(header, `Bearer ${secret}`)) {
    return jsonResponse({ ok: false }, 401);
  }
  try {
    const payments = await reconcilePayments();
    const emailsSent = await flushEmails(50);
    await deleteExpiredRateLimits();
    return jsonResponse({ ok: true, data: { payments, emailsSent } });
  } catch (error) {
    return errorResponse("cron.reconcile", error);
  }
}
