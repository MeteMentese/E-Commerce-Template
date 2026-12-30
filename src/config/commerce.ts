/**
 * Pricing rules. All amounts are integer minor units (kuruş).
 *
 * THE VALUES BELOW ARE DEMONSTRATION VALUES. They are not tax or legal advice.
 * Confirm VAT rates, shipping prices and limits for your business before you
 * accept live payments.
 */
export const commerceConfig = {
  shipping: {
    /** Flat price for any order that contains a physical product. */
    flatRateMinor: 7_990,
    /** Free above this discounted subtotal. `null` disables free shipping. */
    freeFromMinor: 100_000 as number | null,
  },

  tax: {
    /**
     * "included": prices already contain VAT and the amount is shown for information.
     * "excluded": VAT is added on top at checkout.
     * "none":     no VAT line.
     */
    mode: "included" as "included" | "excluded" | "none",
    /** Basis points: 2000 = 20%. One demonstration rate for everything. */
    rateBps: 2_000,
  },

  limits: {
    maxQuantityPerItem: 10,
    maxDistinctItems: 50,
    /** Orders above this are refused. Must stay below the 32-bit integer limit. */
    maxOrderTotalMinor: 1_000_000_000,
    /** The smallest amount that can be charged. Zero-total orders are refused. */
    minOrderTotalMinor: 100,
  },

  checkout: {
    /** Unpaid stock is held this long. Keep it above the payment page lifetime. */
    reservationMinutes: 40,
  },

  payments: {
    /**
     * Instalment options offered by iyzico. Only single payment is enabled:
     * the charged amount must equal the order total, and instalment surcharges
     * could change it. Read docs/iyzico-setup.md before adding options.
     */
    enabledInstallments: [1],
  },

  catalog: { pageSize: 12, featuredCount: 4, lowStockThreshold: 5 },

  downloads: { signedUrlSeconds: 60 },
};
