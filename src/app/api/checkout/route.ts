import { requireUser } from "@/features/auth/session";
import { createCheckout } from "@/features/orders/checkout";
import { getLocale } from "@/i18n/server";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  assertSameOrigin,
  clientIpFrom,
  getClientIpHash,
  readLimitedBody,
} from "@/lib/security/request";
import { parseInput } from "@/lib/utils/action";
import { AppError } from "@/lib/utils/errors";
import { errorResponse, jsonResponse } from "@/lib/utils/http";
import { checkoutRequestSchema } from "@/schemas/checkout";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await enforceRateLimit("checkout", user.id);
    const body = await readLimitedBody(request, 16 * 1024);
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      throw new AppError("INVALID_INPUT");
    }
    const result = await createCheckout(user, parseInput(checkoutRequestSchema, json), {
      ip: clientIpFrom(request.headers),
      ipHash: await getClientIpHash(),
      locale: await getLocale(),
    });
    return jsonResponse({ ok: true, data: result });
  } catch (error) {
    return errorResponse("checkout", error);
  }
}
