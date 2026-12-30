import { ProductImage } from "@/components/products/product-image";
import { TotalsList } from "@/components/cart/totals";
import { siteConfig } from "@/config/site";
import type { OrderItemModel, OrderModel } from "@/generated/prisma/models";
import { getLocale } from "@/i18n/server";
import { formatMoney } from "@/lib/utils/money";

/** Names and prices come from the order's own snapshot, never from the product. */
export async function OrderItems({ order }: { order: OrderModel & { items: OrderItemModel[] } }) {
  const locale = await getLocale();
  const money = (minor: number) => formatMoney(minor, order.currency, siteConfig.locales[locale]);
  return (
    <div className="grid gap-6">
      <ul className="border-t">
        {order.items.map((item) => (
          <li
            key={item.id}
            className="grid grid-cols-[4rem_1fr_auto] items-center gap-4 border-b py-4"
          >
            <ProductImage src={item.imageUrl} alt="" sizes="64px" />
            <div>
              <p className="font-medium">{item.productName}</p>
              <p className="text-muted-foreground">
                {item.quantity} × {money(item.unitPriceMinor)}
              </p>
            </div>
            <p className="font-semibold">{money(item.subtotalMinor)}</p>
          </li>
        ))}
      </ul>
      <div className="w-full max-w-sm justify-self-end">
        <TotalsList
          totals={{
            currency: order.currency,
            subtotalMinor: order.subtotalMinor,
            discountMinor: order.discountMinor,
            shippingMinor: order.shippingMinor,
            taxMinor: order.taxMinor,
            taxIncluded: order.taxIncluded,
            totalMinor: order.totalMinor,
            requiresShipping: order.requiresShipping,
          }}
        />
      </div>
    </div>
  );
}
