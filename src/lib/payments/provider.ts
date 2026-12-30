import "server-only";
import { getEnv } from "@/lib/env";
import { createIyzicoProvider } from "./iyzico";
import { createMockProvider } from "./mock/provider";
import type { PaymentProvider, PaymentProviderName } from "./types";

/**
 * The provider for NEW payments comes from PAYMENT_PROVIDER. Existing payments
 * keep using the provider stored on the row, so pass that name for retrieval
 * and refunds. To add a provider, implement PaymentProvider and add a case.
 */
export function getPaymentProvider(name?: string): PaymentProvider {
  const env = getEnv();
  const selected = (name ?? env.PAYMENT_PROVIDER) as PaymentProviderName;
  switch (selected) {
    case "iyzico":
      return createIyzicoProvider(env);
    case "mock":
      return createMockProvider(env);
    default:
      throw new Error("Unknown payment provider");
  }
}
