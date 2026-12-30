"use server";

import { getCurrentUser, requireUser } from "@/features/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/request";
import { parseInput, runAction } from "@/lib/utils/action";
import { cartItemSchema, cartItemsSchema, couponCodeSchema } from "@/schemas/cart";
import { uuidSchema } from "@/schemas/common";
import {
  addToCart,
  clearCart,
  getCartForUser,
  mergeGuestCart,
  quoteItems,
  removeFromCart,
  setCartCoupon,
  setCartQuantity,
} from "./service";

async function customer() {
  const user = await requireUser();
  await enforceRateLimit("cart", user.id);
  return user;
}

export async function getCartAction() {
  return runAction("cart.get", async () => getCartForUser((await requireUser()).id));
}

/** Prices a visitor's browser cart. Only ids and quantities are read from it. */
export async function quoteGuestCartAction(items: unknown) {
  return runAction("cart.quoteGuest", async () => {
    await enforceRateLimit("cart", `ip:${await getClientIp()}`);
    return quoteItems(parseInput(cartItemsSchema, items));
  });
}

export async function addToCartAction(input: unknown) {
  return runAction("cart.add", async () => {
    const user = await customer();
    return addToCart(user.id, parseInput(cartItemSchema, input));
  });
}

export async function setCartQuantityAction(input: unknown) {
  return runAction("cart.setQuantity", async () => {
    const user = await customer();
    return setCartQuantity(user.id, parseInput(cartItemSchema, input));
  });
}

export async function removeFromCartAction(productId: string) {
  return runAction("cart.remove", async () => {
    const user = await customer();
    return removeFromCart(user.id, parseInput(uuidSchema, productId));
  });
}

export async function clearCartAction() {
  return runAction("cart.clear", async () => clearCart((await customer()).id));
}

export async function mergeGuestCartAction(items: unknown) {
  return runAction("cart.merge", async () => {
    const user = await customer();
    return mergeGuestCart(user.id, parseInput(cartItemsSchema, items));
  });
}

export async function setCouponAction(code: string | null) {
  return runAction("cart.coupon", async () => {
    const user = await requireUser();
    await enforceRateLimit("coupon", user.id);
    return setCartCoupon(user.id, code === null ? null : parseInput(couponCodeSchema, code));
  });
}

/** Prices one product for "Buy now", optionally with a coupon. */
export async function quoteBuyNowAction(input: unknown, code: string | null) {
  return runAction("cart.quoteBuyNow", async () => {
    const user = await getCurrentUser();
    await enforceRateLimit("coupon", user ? user.id : `ip:${await getClientIp()}`);
    return quoteItems([parseInput(cartItemSchema, input)], {
      userId: user?.id ?? null,
      couponCode: code === null ? null : parseInput(couponCodeSchema, code),
    });
  });
}
