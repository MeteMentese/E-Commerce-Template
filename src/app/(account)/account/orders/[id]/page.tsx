import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AddressBlock } from "@/components/account/address-block";
import { OrderItems } from "@/components/account/order-items";
import {
  FulfillmentStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "@/components/account/order-status";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { requireUserPage } from "@/features/auth/session";
import { getOrderForUser } from "@/features/orders/queries";
import { getLocale, getMessages } from "@/i18n/server";
import { formatDate } from "@/lib/utils/dates";
import { formatMoney } from "@/lib/utils/money";
import { fill } from "@/lib/utils/text";
import { uuidSchema } from "@/schemas/common";

export default async function OrderPage(props: PageProps<"/account/orders/[id]">) {
  const id = uuidSchema.safeParse((await props.params).id);
  if (!id.success) notFound();
  const user = await requireUserPage(`/account/orders/${id.data}`);
  const [order, m, locale] = await Promise.all([
    getOrderForUser(user.id, id.data),
    getMessages(),
    getLocale(),
  ]);
  if (!order) notFound();
  const openPayment =
    order.status === "PENDING" && order.expiresAt > new Date()
      ? order.payments.find((p) => p.status === "PROCESSING" && p.fraudStatus === null)
      : undefined;
  const detail = (label: string, value: ReactNode) => (
    <div className="grid content-start justify-items-start gap-1.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl">{fill(m.order.number, { number: order.number })}</h1>
        <OrderStatusBadge status={order.status} />
        {order.payments.some((payment) => payment.provider === "mock") && (
          <Badge tone="warning">{m.order.simulated}</Badge>
        )}
      </div>
      {order.needsReview && <Alert tone="warning">{m.order.review}</Alert>}
      {order.status === "PENDING" && !order.needsReview && (
        <Alert tone="warning" title={m.order.pendingNotice}>
          {openPayment?.paymentPageUrl && (
            <Button size="sm" asChild className="justify-self-start">
              <a href={openPayment.paymentPageUrl}>{m.order.continuePayment}</a>
            </Button>
          )}
        </Alert>
      )}
      <dl className="grid gap-6 border-y py-6 sm:grid-cols-2 xl:grid-cols-4">
        {detail(m.order.date, formatDate(order.createdAt, locale, true))}
        {detail(m.order.payment, <PaymentStatusBadge status={order.paymentStatus} />)}
        {detail(m.order.delivery, <FulfillmentStatusBadge status={order.fulfillmentStatus} />)}
        {order.trackingNumber &&
          detail(
            m.order.tracking,
            [order.carrier, order.trackingNumber].filter(Boolean).join(", "),
          )}
      </dl>
      <section>
        <h2 className="mb-4 text-xl">{m.order.items}</h2>
        <OrderItems order={order} />
        {order.items.some((item) => item.entitlement?.status === "ACTIVE") && (
          <Button variant="outline" asChild className="mt-4">
            <Link href="/account/downloads">{m.result.downloads}</Link>
          </Button>
        )}
      </section>
      <div className="grid gap-8 sm:grid-cols-2">
        {order.shippingAddress && (
          <section>
            <h2 className="mb-2 text-lg">{m.order.shippingAddress}</h2>
            <AddressBlock address={order.shippingAddress} />
          </section>
        )}
        <section>
          <h2 className="mb-2 text-lg">{m.order.billingAddress}</h2>
          <AddressBlock address={order.billingAddress} />
        </section>
      </div>
      {order.refunds.some((refund) => refund.status !== "FAILED") && (
        <section>
          <h2 className="mb-3 text-lg">{m.order.refunds}</h2>
          <ul className="border-t">
            {order.refunds
              .filter((refund) => refund.status !== "FAILED")
              .map((refund) => (
                <li
                  key={refund.id}
                  className="flex items-center justify-between gap-4 border-b py-3"
                >
                  <span>{formatDate(refund.createdAt, locale)}</span>
                  <RefundStatusBadge status={refund.status} />
                  <span className="font-semibold">
                    {formatMoney(refund.amountMinor, refund.currency, siteConfig.locales[locale])}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}
