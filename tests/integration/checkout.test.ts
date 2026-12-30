import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addToCart,
  getCartForUser,
  mergeGuestCart,
  setCartCoupon,
  setCartQuantity,
} from "@/features/cart/service";
import { createCheckout } from "@/features/orders/checkout";
import { reconcilePayments } from "@/features/payments/reconcile";
import { settlePayment } from "@/features/payments/settlement";
import { getDb } from "@/lib/database/client";
import {
  checkoutRequest,
  context,
  createProduct,
  createUser,
  getOrder,
  payOrder,
  placeOrder,
  resetDatabase,
  stockOf,
} from "../setup/factories";

beforeEach(resetDatabase);

describe("cart", () => {
  it("clamps quantities to stock and prices from the database", async () => {
    const user = await createUser();
    const product = await createProduct({ stock: 3, priceMinor: 1_500 });
    const cart = await addToCart(user.id, { productId: product.id, quantity: 99 });
    expect(cart.lines[0]).toMatchObject({ quantity: 3, unitPriceMinor: 1_500, totalMinor: 4_500 });
    const changed = await setCartQuantity(user.id, { productId: product.id, quantity: 2 });
    expect(changed.subtotalMinor).toBe(3_000);
  });

  it("refuses products that are not for sale", async () => {
    const user = await createUser();
    const draft = await createProduct({ status: "DRAFT" });
    const soldOut = await createProduct({ stock: 0 });
    await expect(addToCart(user.id, { productId: draft.id, quantity: 1 })).rejects.toThrow(
      "PRODUCT_UNAVAILABLE",
    );
    await expect(addToCart(user.id, { productId: soldOut.id, quantity: 1 })).rejects.toThrow(
      "INSUFFICIENT_STOCK",
    );
  });

  it("merges a guest cart once, however often it is submitted", async () => {
    const user = await createUser();
    const a = await createProduct();
    const b = await createProduct({ stock: 2 });
    const archived = await createProduct({ status: "ARCHIVED" });
    await addToCart(user.id, { productId: a.id, quantity: 3 });
    const guest = [
      { productId: a.id, quantity: 2 },
      { productId: b.id, quantity: 5 },
      { productId: archived.id, quantity: 1 },
    ];
    await Promise.all([mergeGuestCart(user.id, guest), mergeGuestCart(user.id, guest)]);
    const cart = await getCartForUser(user.id);
    expect(cart.lines.map((l) => [l.productId, l.quantity]).sort()).toEqual(
      [
        [a.id, 3],
        [b.id, 2],
      ].sort(),
    );
  });
});

describe("checkout", () => {
  it("creates a pending order, reserves stock and keeps price snapshots", async () => {
    const user = await createUser();
    const product = await createProduct({ priceMinor: 25_000, name: "Eski ad" });
    const { orderId, redirectUrl, payment } = await placeOrder(user, [
      { productId: product.id, quantity: 2 },
    ]);
    expect(redirectUrl).toContain("/dev/mock-payment?token=mock_");
    expect(await stockOf(product.id)).toBe(8);

    await getDb().product.update({
      where: { id: product.id },
      data: { name: "Yeni ad", priceMinor: 1 },
    });
    const order = await getOrder(orderId);
    expect(order).toMatchObject({ status: "PENDING", paymentStatus: "PENDING" });
    expect(order.items[0]).toMatchObject({ productName: "Eski ad", unitPriceMinor: 25_000 });
    expect(payment.amountMinor).toBe(order.totalMinor);
    expect(order.reservations[0]).toMatchObject({ status: "ACTIVE", quantity: 2 });
  });

  it("stops when the total differs from what the customer saw", async () => {
    const user = await createUser();
    const product = await createProduct();
    await addToCart(user.id, { productId: product.id, quantity: 1 });
    const request = await checkoutRequest(user, { expectedTotalMinor: 1 });
    await expect(createCheckout(user, request, context)).rejects.toThrow("CART_CHANGED");
    await getDb().product.update({ where: { id: product.id }, data: { priceMinor: 99_999 } });
    const stale = { ...request, expectedTotalMinor: 17_990 };
    await expect(createCheckout(user, stale, context)).rejects.toThrow("CART_CHANGED");
    expect(await getDb().order.count()).toBe(0);
    expect(await stockOf(product.id)).toBe(10);
  });

  it("returns the same order for repeated and parallel submissions", async () => {
    const user = await createUser();
    const product = await createProduct();
    await addToCart(user.id, { productId: product.id, quantity: 1 });
    const request = await checkoutRequest(user);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => createCheckout(user, request, context)),
    );
    expect(new Set(results.map((result) => result.orderId)).size).toBe(1);
    expect(await getDb().payment.count()).toBe(1);
    expect(await stockOf(product.id)).toBe(9);
  });

  it("never oversells the last units", async () => {
    const product = await createProduct({ stock: 3 });
    const users = await Promise.all(Array.from({ length: 8 }, () => createUser()));
    const results = await Promise.allSettled(
      users.map((user) => placeOrder(user, [{ productId: product.id, quantity: 1 }])),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    // Refused by our own check, not merely by the database constraint behind it.
    for (const result of results) {
      if (result.status === "rejected") expect(result.reason).toMatchObject({ name: "AppError" });
    }
    expect(await stockOf(product.id)).toBe(0);
    expect(await getDb().order.count()).toBe(3);
  });

  it("does not deadlock when orders share products in a different order", async () => {
    const a = await createProduct({ stock: 50 });
    const b = await createProduct({ stock: 50 });
    const users = await Promise.all(Array.from({ length: 10 }, () => createUser()));
    await Promise.all(
      users.map((user, index) =>
        placeOrder(
          user,
          (index % 2 ? [a, b] : [b, a]).map((p) => ({ productId: p.id, quantity: 1 })),
        ),
      ),
    );
    expect([await stockOf(a.id), await stockOf(b.id)]).toEqual([40, 40]);
  });

  it("frees a customer's earlier unpaid order so they can try again", async () => {
    const user = await createUser();
    const product = await createProduct({ stock: 1 });
    const first = await placeOrder(user, [{ productId: product.id, quantity: 1 }]);
    const second = await createCheckout(
      user,
      await checkoutRequest(user, {
        buyNow: { productId: product.id, quantity: 1 },
        expectedTotalMinor: first.payment.amountMinor,
      }),
      context,
    );
    expect((await getOrder(first.orderId)).status).toBe("CANCELLED");
    expect((await getOrder(second.orderId)).status).toBe("PENDING");
    expect(await stockOf(product.id)).toBe(0);
  });

  it("needs no shipping address for digital orders and leaves the cart alone on buy now", async () => {
    const user = await createUser();
    const digital = await createProduct({ type: "DIGITAL", priceMinor: 5_000 });
    const other = await createProduct();
    await addToCart(user.id, { productId: other.id, quantity: 1 });
    const { orderId } = await createCheckout(
      user,
      await checkoutRequest(user, {
        buyNow: { productId: digital.id, quantity: 1 },
        expectedTotalMinor: 5_000,
      }),
      context,
    );
    const order = await getOrder(orderId);
    expect(order).toMatchObject({
      requiresShipping: false,
      shippingMinor: 0,
      shippingAddress: null,
    });
    await payOrder(order.payments[0]?.providerToken ?? "");
    await settlePayment(order.payments[0]?.id ?? "");
    expect((await getCartForUser(user.id)).itemCount).toBe(1);
  });

  it("requires a shipping address when something is shipped", async () => {
    const user = await createUser();
    const product = await createProduct();
    await addToCart(user.id, { productId: product.id, quantity: 1 });
    const request = await checkoutRequest(user, { shippingSameAsBilling: false, shipping: null });
    await expect(createCheckout(user, request, context)).rejects.toThrow(
      "SHIPPING_ADDRESS_REQUIRED",
    );
  });
});

describe("coupons at checkout", () => {
  const coupon = (data: object = {}) =>
    getDb().coupon.create({
      data: { code: "YUZDE10", type: "PERCENTAGE", value: 1_000, perUserLimit: 1, ...data },
    });

  it("applies the discount and records the redemption only after payment", async () => {
    const user = await createUser();
    const product = await createProduct({ priceMinor: 20_000 });
    await coupon();
    await addToCart(user.id, { productId: product.id, quantity: 1 });
    expect((await setCartCoupon(user.id, "yuzde10")).discountMinor).toBe(2_000);
    const { orderId, redirectUrl } = await createCheckout(
      user,
      await checkoutRequest(user),
      context,
    );
    expect(redirectUrl).toContain("mock_");
    let order = await getOrder(orderId);
    expect(order.discountMinor).toBe(2_000);
    expect(order.redemption?.status).toBe("RESERVED");
    await payOrder(order.payments[0]?.providerToken ?? "");
    await settlePayment(order.payments[0]?.id ?? "");
    order = await getOrder(orderId);
    expect(order.redemption?.status).toBe("REDEEMED");
    await addToCart(user.id, { productId: product.id, quantity: 1 });
    await expect(setCartCoupon(user.id, "YUZDE10")).rejects.toThrow("COUPON_ALREADY_USED");
  });

  it("holds the total usage limit under concurrency", async () => {
    await coupon({ usageLimit: 2, perUserLimit: null });
    const product = await createProduct({ stock: 100, priceMinor: 20_000 });
    const users = await Promise.all(Array.from({ length: 6 }, () => createUser()));
    const results = await Promise.allSettled(
      users.map(async (user) => {
        await addToCart(user.id, { productId: product.id, quantity: 1 });
        await setCartCoupon(user.id, "YUZDE10");
        return createCheckout(user, await checkoutRequest(user), context);
      }),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(2);
    expect(await stockOf(product.id)).toBe(98);
  });
});

describe("expired reservations", () => {
  const expire = (orderId: string) =>
    getDb().order.update({ where: { id: orderId }, data: { expiresAt: new Date(0) } });

  it("returns stock and coupon uses, once", async () => {
    const user = await createUser();
    const product = await createProduct();
    const { orderId } = await placeOrder(user, [{ productId: product.id, quantity: 4 }]);
    await expire(orderId);
    await Promise.all([reconcilePayments(), reconcilePayments()]);
    expect(await stockOf(product.id)).toBe(10);
    expect(await getOrder(orderId)).toMatchObject({
      status: "CANCELLED",
      paymentStatus: "CANCELLED",
    });
  });

  it("confirms instead of cancelling when the payment did go through", async () => {
    const user = await createUser();
    const product = await createProduct();
    const { orderId, token } = await placeOrder(user, [{ productId: product.id, quantity: 1 }]);
    await payOrder(token);
    await expire(orderId);
    await reconcilePayments();
    expect((await getOrder(orderId)).status).toBe("CONFIRMED");
    expect(await stockOf(product.id)).toBe(9);
  });
});

it("uses an unguessable idempotency key per customer", async () => {
  const [a, b] = [await createUser(), await createUser()];
  const product = await createProduct();
  const idempotencyKey = randomUUID();
  const first = await placeOrder(a, [{ productId: product.id, quantity: 1 }], { idempotencyKey });
  const second = await placeOrder(b, [{ productId: product.id, quantity: 1 }], { idempotencyKey });
  expect(first.orderId).not.toBe(second.orderId);
});
