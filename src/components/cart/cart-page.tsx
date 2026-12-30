"use client";

import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { ProductImage } from "@/components/products/product-image";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { QuantityInput } from "@/components/ui/quantity-input";
import { Skeleton } from "@/components/ui/skeleton";
import { setCouponAction } from "@/features/cart/actions";
import type { CartLine, CartView } from "@/features/cart/types";
import { useI18n } from "@/i18n/client";
import type { ActionResult } from "@/lib/utils/errors";
import { fill } from "@/lib/utils/text";
import { useCart } from "./cart-provider";
import { CouponForm } from "./coupon-form";
import { TotalsList } from "./totals";

export function CartPageContent({ couponsEnabled }: { couponsEnabled: boolean }) {
  const { cart, ready, isAuthenticated, clear, replace } = useCart();
  const { m, errorText } = useI18n();
  const [clearing, startClearing] = useTransition();

  if (!ready) {
    return (
      <div className="grid gap-4" aria-busy>
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    );
  }
  if (cart.lines.length === 0) {
    return (
      <EmptyState title={m.cart.emptyTitle} body={m.cart.emptyBody}>
        <Button asChild>
          <Link href="/products">{m.cart.continue}</Link>
        </Button>
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
      <div>
        <ul className="border-t">
          {cart.lines.map((line) => (
            <CartRow key={line.productId} line={line} currency={cart.currency} />
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap justify-between gap-4">
          <Button variant="link" size="inline" asChild>
            <Link href="/products">{m.cart.continue}</Link>
          </Button>
          <Button
            variant="link"
            size="inline"
            pending={clearing}
            onClick={() =>
              startClearing(async () => {
                const result = await clear();
                if (result.ok) toast.success(m.cart.cleared);
                else toast.error(errorText(result.code));
              })
            }
          >
            {m.cart.clear}
          </Button>
        </div>
      </div>
      <aside className="grid content-start gap-6 lg:sticky lg:top-24" aria-label={m.summary.title}>
        <h2 className="text-xl">{m.summary.title}</h2>
        {couponsEnabled && isAuthenticated && (
          <CouponForm
            coupon={cart.coupon}
            apply={async (code) => {
              const result = await setCouponAction(code);
              if (result.ok) replace(result.data);
              return result;
            }}
          />
        )}
        <TotalsList totals={cart} />
        {cart.canCheckout ? (
          <Button size="lg" asChild>
            <Link href="/checkout">{m.cart.checkout}</Link>
          </Button>
        ) : (
          <Alert tone="warning">{m.cart.fixIssues}</Alert>
        )}
        {!isAuthenticated && <p className="text-sm text-muted-foreground">{m.cart.loginNote}</p>}
      </aside>
    </div>
  );
}

function CartRow({ line, currency }: { line: CartLine; currency: string }) {
  const { setQuantity, remove } = useCart();
  const { m, money, errorText } = useI18n();
  const [pending, start] = useTransition();
  const run = (work: () => Promise<ActionResult<CartView>>, success?: string) =>
    start(async () => {
      const result = await work();
      if (!result.ok) toast.error(errorText(result.code));
      else if (success) toast.success(success);
    });
  const buyable = line.issue === null || line.issue === "QUANTITY_REDUCED";
  return (
    <li
      className="grid grid-cols-[5rem_1fr] gap-4 border-b py-5 sm:grid-cols-[7rem_1fr] sm:gap-6"
      data-testid="cart-line"
    >
      <ProductImage src={line.imageUrl} alt="" sizes="112px" />
      <div className="grid content-between gap-3">
        <div className="flex justify-between gap-4">
          <div>
            <Link
              href={`/products/${line.slug}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {line.name}
            </Link>
            <p className="text-sm text-muted-foreground">
              {m.cart.unitPrice}: {money(line.unitPriceMinor, currency)}
            </p>
          </div>
          {buyable && <p className="font-semibold">{money(line.totalMinor, currency)}</p>}
        </div>
        {line.issue && (
          <p className="text-destructive" role="alert">
            {line.issue === "UNAVAILABLE"
              ? m.cart.issueUnavailable
              : line.issue === "OUT_OF_STOCK"
                ? m.cart.issueOutOfStock
                : fill(m.cart.issueReduced, { count: line.maxQuantity })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          {line.issue === null && line.maxQuantity > 1 && (
            <QuantityInput
              value={line.quantity}
              max={line.maxQuantity}
              disabled={pending}
              onChange={(quantity) =>
                run(() => setQuantity({ productId: line.productId, quantity }))
              }
            />
          )}
          {line.issue === "QUANTITY_REDUCED" && (
            <Button
              variant="outline"
              pending={pending}
              onClick={() =>
                run(() => setQuantity({ productId: line.productId, quantity: line.maxQuantity }))
              }
            >
              {fill(m.cart.updateTo, { count: line.maxQuantity })}
            </Button>
          )}
          <Button
            variant="link"
            size="inline"
            disabled={pending}
            aria-label={`${m.common.remove}: ${line.name}`}
            onClick={() => run(() => remove(line.productId), m.cart.removed)}
          >
            {m.common.remove}
          </Button>
        </div>
      </div>
    </li>
  );
}
