import type { CartItemInput } from "./types";

const KEY = "guest-cart";
const MAX_ITEMS = 50;

/** The browser keeps only ids and quantities. Prices always come from the server. */
export function readGuestCart(): CartItemInput[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (item): item is CartItemInput =>
          typeof item?.productId === "string" &&
          Number.isInteger(item?.quantity) &&
          item.quantity > 0,
      )
      .slice(0, MAX_ITEMS)
      .map(({ productId, quantity }) => ({ productId, quantity }));
  } catch {
    return [];
  }
}

export function writeGuestCart(items: CartItemInput[]) {
  try {
    if (items.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  } catch {
    // Storage can be blocked. The cart then lasts until the page is closed.
  }
}
