import Link from "next/link";
import { siteConfig } from "@/config/site";
import type { listOrdersForUser } from "@/features/orders/queries";
import { getLocale } from "@/i18n/server";
import { formatDate } from "@/lib/utils/dates";
import { formatMoney } from "@/lib/utils/money";
import { OrderStatusBadge } from "./order-status";

type Order = Awaited<ReturnType<typeof listOrdersForUser>>[0][number];

export async function OrderList({ orders }: { orders: Order[] }) {
  const locale = await getLocale();
  return (
    <ul className="border-t">
      {orders.map((order) => (
        <li
          key={order.id}
          className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b px-2 py-4 hover:bg-muted"
          data-testid="order-row"
        >
          <div className="grid gap-1">
            <Link
              href={`/account/orders/${order.id}`}
              className="font-semibold after:absolute after:inset-0"
            >
              {order.number}
            </Link>
            <p className="text-muted-foreground">
              {order.items.map((item) => `${item.productName} × ${item.quantity}`).join(", ")}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <time dateTime={order.createdAt.toISOString()} className="text-muted-foreground">
              {formatDate(order.createdAt, locale)}
            </time>
            <span className="font-semibold">
              {formatMoney(order.totalMinor, order.currency, siteConfig.locales[locale])}
            </span>
            <OrderStatusBadge status={order.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
