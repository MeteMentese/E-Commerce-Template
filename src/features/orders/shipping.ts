import { commerceConfig } from "@/config/commerce";

export type ShippingConfig = typeof commerceConfig.shipping;

/**
 * Demonstration shipping module: a flat rate, free above a threshold. Replace it
 * to price by weight, region or carrier.
 */
export function calculateShipping(
  input: { requiresShipping: boolean; discountedSubtotalMinor: number },
  config: ShippingConfig = commerceConfig.shipping,
): number {
  if (!input.requiresShipping) return 0;
  if (config.freeFromMinor !== null && input.discountedSubtotalMinor >= config.freeFromMinor) {
    return 0;
  }
  return config.flatRateMinor;
}
