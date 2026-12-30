"use client";

import { mergeGuestCartAction } from "@/features/cart/actions";
import { readGuestCart, writeGuestCart } from "@/features/cart/guest-storage";

/** Moves the visitor's cart into the account first, so checkout opens with it. */
export async function continueAfterLogin(path: string) {
  const items = readGuestCart();
  if (items.length > 0) {
    const result = await mergeGuestCartAction(items);
    if (result.ok) writeGuestCart([]);
  }
  window.location.assign(path);
}
