import { describe, expect, it } from "vitest";
import { evaluateCoupon, type CouponRules } from "@/features/orders/discounts";
import { calculateTotals } from "@/features/orders/pricing";

const shipping = { flatRateMinor: 5_000, freeFromMinor: 50_000 };
const includedTax = { mode: "included" as const, rateBps: 2_000 };
const physical = (unitPriceMinor: number, quantity = 1) => ({
  productId: crypto.randomUUID(),
  type: "PHYSICAL" as const,
  unitPriceMinor,
  quantity,
});

describe("calculateTotals", () => {
  it("adds shipping below the threshold and shows the included tax", () => {
    const totals = calculateTotals(
      { lines: [physical(10_000, 2), physical(333, 3)], discountMinor: 0, shippingEnabled: true },
      { shipping, tax: includedTax },
    );
    expect(totals.subtotalMinor).toBe(20_999);
    expect(totals.shippingMinor).toBe(5_000);
    expect(totals.totalMinor).toBe(25_999);
    expect(totals.taxMinor).toBe(4_333); // 25999 * 20 / 120 = 4333.17
  });

  it("checks the free shipping threshold after the discount", () => {
    const input = { lines: [physical(50_000)], shippingEnabled: true };
    const config = { shipping, tax: includedTax };
    expect(calculateTotals({ ...input, discountMinor: 0 }, config).shippingMinor).toBe(0);
    expect(calculateTotals({ ...input, discountMinor: 1 }, config).shippingMinor).toBe(5_000);
  });

  it("spreads the discount so that lines still add up", () => {
    const totals = calculateTotals(
      {
        lines: [physical(1_000), physical(1_000), physical(1_000)],
        discountMinor: 1_000,
        shippingEnabled: false,
      },
      { shipping, tax: includedTax },
    );
    expect(totals.lines.map((line) => line.discountMinor)).toEqual([334, 333, 333]);
    expect(totals.lines.reduce((sum, line) => sum + line.totalMinor, 0)).toBe(2_000);
  });

  it("never discounts more than the subtotal", () => {
    const totals = calculateTotals(
      { lines: [physical(1_000)], discountMinor: 9_999, shippingEnabled: false },
      { shipping, tax: includedTax },
    );
    expect(totals.discountMinor).toBe(1_000);
    expect(totals.totalMinor).toBe(0);
  });

  it("does not charge shipping for digital-only orders", () => {
    const totals = calculateTotals(
      { lines: [{ ...physical(1_000), type: "DIGITAL" }], discountMinor: 0, shippingEnabled: true },
      { shipping, tax: includedTax },
    );
    expect(totals.requiresShipping).toBe(false);
    expect(totals.shippingMinor).toBe(0);
  });

  it("adds tax on top when prices exclude it", () => {
    const totals = calculateTotals(
      { lines: [physical(10_000)], discountMinor: 0, shippingEnabled: false },
      { shipping, tax: { mode: "excluded", rateBps: 1_000 } },
    );
    expect(totals.taxMinor).toBe(1_000);
    expect(totals.totalMinor).toBe(11_000);
  });

  it.each([0, -1, 1.5, NaN])("rejects quantity %s", (quantity) => {
    expect(() =>
      calculateTotals({
        lines: [physical(100, quantity)],
        discountMinor: 0,
        shippingEnabled: false,
      }),
    ).toThrow(RangeError);
  });

  it("rejects negative and fractional prices", () => {
    for (const price of [-1, 0.5]) {
      expect(() =>
        calculateTotals({ lines: [physical(price)], discountMinor: 0, shippingEnabled: false }),
      ).toThrow(RangeError);
    }
  });
});

describe("evaluateCoupon", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  const coupon: CouponRules = {
    type: "PERCENTAGE",
    value: 1_000,
    minOrderMinor: 0,
    usageLimit: null,
    perUserLimit: null,
    usedCount: 0,
    startsAt: null,
    expiresAt: null,
    isActive: true,
  };
  const evaluate = (changes: Partial<CouponRules>, subtotalMinor = 10_005, customerUses = 0) =>
    evaluateCoupon({ ...coupon, ...changes }, { subtotalMinor, customerUses, now });

  it("calculates percentage and fixed discounts", () => {
    expect(evaluate({})).toEqual({ ok: true, discountMinor: 1_001 });
    expect(evaluate({ type: "FIXED_AMOUNT", value: 2_500 })).toEqual({
      ok: true,
      discountMinor: 2_500,
    });
    expect(evaluate({ type: "FIXED_AMOUNT", value: 99_999 })).toEqual({
      ok: true,
      discountMinor: 10_005,
    });
  });

  it.each([
    [{ isActive: false }, "COUPON_INACTIVE"],
    [{ expiresAt: now }, "COUPON_EXPIRED"],
    [{ startsAt: new Date("2026-07-01") }, "COUPON_NOT_STARTED"],
    [{ usageLimit: 5, usedCount: 5 }, "COUPON_LIMIT_REACHED"],
    [{ minOrderMinor: 10_006 }, "COUPON_MIN_ORDER"],
  ])("rejects %o", (changes, code) => {
    expect(evaluate(changes)).toEqual({ ok: false, code });
  });

  it("enforces the per-customer limit", () => {
    expect(evaluate({ perUserLimit: 1 }, 10_000, 1)).toEqual({
      ok: false,
      code: "COUPON_ALREADY_USED",
    });
  });
});
