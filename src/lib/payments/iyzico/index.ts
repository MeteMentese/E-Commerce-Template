import type { Env } from "@/lib/env";
import type { PaymentProvider } from "../types";
import { initializeCheckoutForm, retrieveCheckoutForm } from "./checkout";
import type { IyzicoConfig } from "./client";
import { refundCheckoutPayment } from "./refund";
import { verifyWebhook } from "./verification";

export function createIyzicoProvider(
  env: Pick<
    Env,
    "IYZICO_API_KEY" | "IYZICO_SECRET_KEY" | "IYZICO_BASE_URL" | "IYZICO_DEFAULT_IDENTITY_NUMBER"
  >,
  overrides: Partial<IyzicoConfig> = {},
): PaymentProvider {
  const { IYZICO_API_KEY, IYZICO_SECRET_KEY, IYZICO_BASE_URL } = env;
  if (!IYZICO_API_KEY || !IYZICO_SECRET_KEY || !IYZICO_BASE_URL) {
    throw new Error("iyzico is not configured");
  }
  const config: IyzicoConfig = {
    apiKey: IYZICO_API_KEY,
    secretKey: IYZICO_SECRET_KEY,
    baseUrl: IYZICO_BASE_URL,
    ...overrides,
  };
  return {
    name: "iyzico",
    requiresIdentityNumber: !env.IYZICO_DEFAULT_IDENTITY_NUMBER,
    initializePayment: (input) =>
      initializeCheckoutForm(config, input, env.IYZICO_DEFAULT_IDENTITY_NUMBER),
    retrievePayment: (input) => retrieveCheckoutForm(config, input),
    verifyNotification: (input) => verifyWebhook(input, config.secretKey),
    refundPayment: (input) => refundCheckoutPayment(config, input),
  };
}
