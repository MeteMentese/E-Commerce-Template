"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  addToCartAction,
  clearCartAction,
  mergeGuestCartAction,
  quoteGuestCartAction,
  removeFromCartAction,
  setCartQuantityAction,
} from "@/features/cart/actions";
import { readGuestCart, writeGuestCart } from "@/features/cart/guest-storage";
import { EMPTY_CART, type CartItemInput, type CartView } from "@/features/cart/types";
import type { ActionResult } from "@/lib/utils/errors";

type CartContextValue = {
  cart: CartView;
  /** False until a visitor's browser cart has been read and priced. */
  ready: boolean;
  isAuthenticated: boolean;
  add: (item: CartItemInput) => Promise<ActionResult<CartView>>;
  setQuantity: (item: CartItemInput) => Promise<ActionResult<CartView>>;
  remove: (productId: string) => Promise<ActionResult<CartView>>;
  clear: () => Promise<ActionResult<CartView>>;
  /** For components that change the cart through another action. */
  replace: (cart: CartView) => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider(props: {
  /** Server cart of a signed-in customer; null for visitors. */
  initialCart: CartView | null;
  children: ReactNode;
}) {
  const isAuthenticated = props.initialCart !== null;
  const [cart, setCart] = useState<CartView>(props.initialCart ?? EMPTY_CART);
  const [ready, setReady] = useState(isAuthenticated);
  const guestItems = useRef<CartItemInput[]>([]);

  const track = useCallback(async (request: Promise<ActionResult<CartView>>) => {
    const result = await request;
    if (result.ok) setCart(result.data);
    return result;
  }, []);

  const updateGuest = useCallback(
    async (items: CartItemInput[]) => {
      const result = await track(quoteGuestCartAction(items));
      if (result.ok) {
        // Forget products that no longer exist.
        const known = new Set(result.data.lines.map((line) => line.productId));
        guestItems.current = items.filter((item) => known.has(item.productId));
        writeGuestCart(guestItems.current);
      }
      return result;
    },
    [track],
  );

  useEffect(() => {
    let active = true;
    const stored = readGuestCart();
    guestItems.current = stored;
    const start = async () => {
      if (stored.length > 0) {
        if (isAuthenticated) {
          // Normally done by the login form; this covers Google and email links.
          const result = await mergeGuestCartAction(stored);
          if (result.ok) writeGuestCart([]);
          if (active && result.ok) setCart(result.data);
        } else {
          const result = await quoteGuestCartAction(stored);
          if (active && result.ok) setCart(result.data);
        }
      }
      if (active) setReady(true);
    };
    void start();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const value = useMemo<CartContextValue>(() => {
    const change = (productId: string, next: (current: number) => number) => {
      const items = guestItems.current;
      const line = cart.lines.find((item) => item.productId === productId);
      const current = items.find((item) => item.productId === productId)?.quantity ?? 0;
      const quantity = Math.min(next(current), line?.maxQuantity || 1_000);
      const rest = items.map((item) =>
        item.productId === productId ? { productId, quantity } : item,
      );
      return updateGuest(
        (current === 0 ? [...rest, { productId, quantity }] : rest).filter((i) => i.quantity > 0),
      );
    };
    return {
      cart,
      ready,
      isAuthenticated,
      add: (item) =>
        isAuthenticated
          ? track(addToCartAction(item))
          : change(item.productId, (current) => current + item.quantity),
      setQuantity: (item) =>
        isAuthenticated
          ? track(setCartQuantityAction(item))
          : change(item.productId, () => item.quantity),
      remove: (productId) =>
        isAuthenticated ? track(removeFromCartAction(productId)) : change(productId, () => 0),
      clear: () => (isAuthenticated ? track(clearCartAction()) : updateGuest([])),
      replace: setCart,
    };
  }, [cart, ready, isAuthenticated, track, updateGuest]);

  return <CartContext value={value}>{props.children}</CartContext>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("CartProvider is missing");
  return value;
}
