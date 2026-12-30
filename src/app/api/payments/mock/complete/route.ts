import { z } from "zod";
import { getEnv } from "@/lib/env";
import {
  assertMockPaymentsAllowed,
  MOCK_OUTCOMES,
  setMockOutcome,
} from "@/lib/payments/mock/provider";
import { paymentCallbackResponse } from "@/lib/payments/routes";
import { readLimitedBody } from "@/lib/security/request";

const schema = z.object({ token: z.string().min(1).max(100), outcome: z.enum(MOCK_OUTCOMES) });

/**
 * Development only. Plays the part of the provider: stores the chosen outcome,
 * then returns through exactly the same callback handling as iyzico.
 */
export async function POST(request: Request) {
  try {
    assertMockPaymentsAllowed(getEnv());
  } catch {
    return new Response(null, { status: 404 });
  }
  const body = await readLimitedBody(request, 4096);
  const parsed = schema.safeParse(Object.fromEntries(new URLSearchParams(body)));
  if (!parsed.success) return new Response(null, { status: 400 });
  await setMockOutcome(parsed.data.token, parsed.data.outcome);
  return paymentCallbackResponse(
    "mock",
    new Request(request.url, { method: "POST", headers: request.headers, body }),
  );
}
