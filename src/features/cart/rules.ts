import { commerceConfig } from "@/config/commerce";

/** The most of one product a customer may hold. Digital products: one. */
export function maxQuantityFor(product: {
  type: "PHYSICAL" | "DIGITAL";
  trackInventory: boolean;
  stock: number;
}): number {
  const limit = product.type === "DIGITAL" ? 1 : commerceConfig.limits.maxQuantityPerItem;
  return product.trackInventory ? Math.max(0, Math.min(limit, product.stock)) : limit;
}

export function clampQuantity(quantity: number, max: number): number {
  if (!Number.isFinite(quantity)) return 0;
  return Math.max(0, Math.min(Math.trunc(quantity), max));
}

/**
 * Guest cart merge rule: for a product in both carts keep the LARGER quantity,
 * capped at what can be bought. Taking the larger value instead of adding makes
 * the merge safe to repeat (refresh, two tabs, double submit).
 */
export function mergeQuantity(account: number, guest: number, max: number): number {
  return clampQuantity(Math.max(account, guest), max);
}
