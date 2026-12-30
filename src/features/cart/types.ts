import type { ErrorCode } from "@/lib/utils/errors";

export type CartItemInput = { productId: string; quantity: number };

export type CartLine = {
  productId: string;
  slug: string;
  name: string;
  type: "PHYSICAL" | "DIGITAL";
  imageUrl: string | null;
  imageAlt: string;
  unitPriceMinor: number;
  quantity: number;
  maxQuantity: number;
  totalMinor: number;
  /** Set when the line blocks checkout. */
  issue: "UNAVAILABLE" | "OUT_OF_STOCK" | "QUANTITY_REDUCED" | null;
};

export type CartView = {
  currency: string;
  lines: CartLine[];
  itemCount: number;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  taxIncluded: boolean;
  totalMinor: number;
  requiresShipping: boolean;
  coupon: { code: string; error: ErrorCode | null } | null;
  /** False when something must be fixed before paying. */
  canCheckout: boolean;
};

export const EMPTY_CART: CartView = {
  currency: "TRY",
  lines: [],
  itemCount: 0,
  subtotalMinor: 0,
  discountMinor: 0,
  shippingMinor: 0,
  taxMinor: 0,
  taxIncluded: true,
  totalMinor: 0,
  requiresShipping: false,
  coupon: null,
  canCheckout: false,
};
