import { allocate } from "@/lib/utils/money";
import { calculateShipping, type ShippingConfig } from "./shipping";
import { calculateTax, type TaxConfig } from "./tax";

export type PricingLine = {
  productId: string;
  type: "PHYSICAL" | "DIGITAL";
  unitPriceMinor: number;
  quantity: number;
};

export type PricedLine = PricingLine & {
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
};

export type Totals = {
  lines: PricedLine[];
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  taxIncluded: boolean;
  totalMinor: number;
  requiresShipping: boolean;
};

export function sumLines(lines: PricingLine[]): number {
  return lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
}

/**
 * The single place where an order total is computed. Cart, checkout and tests
 * all call it, always with prices loaded from the database.
 */
export function calculateTotals(
  input: { lines: PricingLine[]; discountMinor: number; shippingEnabled: boolean },
  config?: { shipping?: ShippingConfig; tax?: TaxConfig },
): Totals {
  for (const line of input.lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new RangeError("Quantity must be a positive integer");
    }
    if (!Number.isInteger(line.unitPriceMinor) || line.unitPriceMinor < 0) {
      throw new RangeError("Price must be a non-negative integer");
    }
  }
  const subtotalMinor = sumLines(input.lines);
  const discountMinor = Math.max(0, Math.min(input.discountMinor, subtotalMinor));
  const lineSubtotals = input.lines.map((line) => line.unitPriceMinor * line.quantity);
  const lineDiscounts = allocate(discountMinor, lineSubtotals);

  const lines = input.lines.map((line, index) => {
    const lineSubtotal = lineSubtotals[index] ?? 0;
    const lineDiscount = lineDiscounts[index] ?? 0;
    return {
      ...line,
      subtotalMinor: lineSubtotal,
      discountMinor: lineDiscount,
      totalMinor: lineSubtotal - lineDiscount,
    };
  });

  const requiresShipping =
    input.shippingEnabled && input.lines.some((line) => line.type === "PHYSICAL");
  const discountedSubtotalMinor = subtotalMinor - discountMinor;
  const shippingMinor = calculateShipping(
    { requiresShipping, discountedSubtotalMinor },
    config?.shipping,
  );
  const beforeTax = discountedSubtotalMinor + shippingMinor;
  const tax = calculateTax(beforeTax, config?.tax);

  return {
    lines,
    subtotalMinor,
    discountMinor,
    shippingMinor,
    taxMinor: tax.taxMinor,
    taxIncluded: tax.included,
    totalMinor: beforeTax + (tax.included ? 0 : tax.taxMinor),
    requiresShipping,
  };
}
