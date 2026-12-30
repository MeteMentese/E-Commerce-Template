"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import { QuantityInput } from "@/components/ui/quantity-input";
import { useI18n } from "@/i18n/client";

export function PurchasePanel(props: {
  productId: string;
  maxQuantity: number;
  cartEnabled: boolean;
}) {
  const { m, errorText } = useI18n();
  const { add } = useCart();
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [adding, startAdding] = useTransition();
  const [buying, startBuying] = useTransition();
  const soldOut = props.maxQuantity === 0;

  return (
    <div className="grid gap-4">
      {props.maxQuantity > 1 && (
        <QuantityInput value={quantity} max={props.maxQuantity} onChange={setQuantity} />
      )}
      <div className="flex flex-wrap gap-3">
        {props.cartEnabled && (
          <Button
            size="lg"
            className="flex-1"
            disabled={soldOut}
            pending={adding}
            onClick={() =>
              startAdding(async () => {
                const result = await add({ productId: props.productId, quantity });
                if (!result.ok) {
                  toast.error(errorText(result.code));
                  return;
                }
                toast.success(m.products.added, {
                  action: { label: m.products.viewCart, onClick: () => router.push("/cart") },
                });
              })
            }
          >
            {soldOut ? m.products.outOfStock : m.products.addToCart}
          </Button>
        )}
        <Button
          size="lg"
          variant={props.cartEnabled ? "outline" : "default"}
          className="flex-1"
          disabled={soldOut}
          pending={buying}
          onClick={() =>
            startBuying(() =>
              router.push(`/checkout?product=${props.productId}&quantity=${quantity}`),
            )
          }
        >
          {m.products.buyNow}
        </Button>
      </div>
    </div>
  );
}
