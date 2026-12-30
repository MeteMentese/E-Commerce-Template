import Link from "next/link";
import { notFound } from "next/navigation";
import { AddressBlock } from "@/components/account/address-block";
import { OrderItems } from "@/components/account/order-items";
import {
  FulfillmentStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "@/components/account/order-status";
import { getFormatters } from "@/components/admin/money";
import {
  FulfillmentForm,
  RecheckPaymentButton,
  RefundDialog,
  ResolveRefund,
  ResolveReviewButton,
} from "@/components/admin/order-actions";
import { Alert } from "@/components/ui/alert";
import { legalDocuments, type LegalDocumentKey } from "@/config/legal";
import { getAdminOrder } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { nextFulfillmentStatuses } from "@/features/orders/transitions";
import { getAdminMessages, getLocale, getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";
import { formatTurkishPhone, uuidSchema } from "@/schemas/common";

export default async function AdminOrderPage(props: PageProps<"/admin/orders/[id]">) {
  await requireAdminPage();
  const id = uuidSchema.safeParse((await props.params).id);
  const order = id.success ? await getAdminOrder(id.data) : null;
  if (!order) notFound();
  const [m, shop, format, locale] = await Promise.all([
    getAdminMessages(),
    getMessages(),
    getFormatters(),
    getLocale(),
  ]);
  const reason = order.reviewReason as keyof typeof m.reviewReasons | null;
  const refundable = (paymentId: string, amountMinor: number) =>
    amountMinor -
    order.refunds
      .filter((refund) => refund.paymentId === paymentId && refund.status !== "FAILED")
      .reduce((sum, refund) => sum + refund.amountMinor, 0);

  return (
    <div className="grid gap-10">
      <div>
        <Link href="/admin/orders" className="underline underline-offset-4">
          {m.orders}
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="mr-2 text-3xl">{fill(shop.order.number, { number: order.number })}</h1>
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
          <FulfillmentStatusBadge status={order.fulfillmentStatus} />
        </div>
        <p className="mt-2 text-muted-foreground">{format.date(order.createdAt)}</p>
      </div>

      {order.needsReview && (
        <Alert tone="error" title={m.reviewTitle}>
          <p>
            {reason && reason in m.reviewReasons ? m.reviewReasons[reason] : order.reviewReason}
          </p>
          <ResolveReviewButton orderId={order.id} />
        </Alert>
      )}

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-14">
        <div className="grid content-start gap-12">
          <section>
            <h2 className="mb-4 text-xl">{shop.order.items}</h2>
            <OrderItems order={order} />
          </section>

          <section>
            <h2 className="mb-3 text-xl">{m.attempts}</h2>
            <ul className="border-t">
              {order.payments.map((payment) => {
                const left = refundable(payment.id, payment.amountMinor);
                const paid =
                  payment.status === "SUCCEEDED" || payment.status === "PARTIALLY_REFUNDED";
                return (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-4 border-b py-4"
                  >
                    <div className="grid min-w-0 justify-items-start gap-1">
                      <p className="flex flex-wrap items-center gap-3">
                        <strong>{format.money(payment.amountMinor, payment.currency)}</strong>
                        <PaymentStatusBadge status={payment.status} />
                      </p>
                      <p className="max-w-full text-sm break-all text-muted-foreground">
                        {payment.provider === "mock" ? shop.order.simulated : payment.provider}
                        {payment.providerPaymentId && `, ${payment.providerPaymentId}`}
                        {payment.failureCode && `, ${m.failureCode}: ${payment.failureCode}`}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {format.date(payment.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!paid && payment.status !== "REFUNDED" && payment.providerToken && (
                        <RecheckPaymentButton paymentId={payment.id} />
                      )}
                      {paid && left > 0 && (
                        <RefundDialog
                          key={left}
                          paymentId={payment.id}
                          refundableMinor={left}
                          currency={payment.currency}
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {order.refunds.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl">{m.refundHistory}</h2>
              <ul className="border-t">
                {order.refunds.map((refund) => (
                  <li key={refund.id} className="grid gap-3 border-b py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="flex items-center gap-3">
                        <strong>{format.money(refund.amountMinor, refund.currency)}</strong>
                        <RefundStatusBadge status={refund.status} />
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {format.date(refund.createdAt)}
                        {refund.requestedBy && `, ${refund.requestedBy.fullName}`}
                      </span>
                    </div>
                    {refund.reason && <p>{refund.reason}</p>}
                    {refund.failureCode && (
                      <p className="text-sm text-muted-foreground">
                        {m.failureCode}: {refund.failureCode}
                      </p>
                    )}
                    {(refund.status === "UNKNOWN" || refund.status === "PENDING") && (
                      <ResolveRefund refundId={refund.id} />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="grid content-start gap-8">
          <section>
            <h2 className="mb-3 text-lg">{m.fulfillmentTitle}</h2>
            {order.trackingNumber && (
              <p className="mb-3">
                {[order.carrier, order.trackingNumber].filter(Boolean).join(", ")}
              </p>
            )}
            <FulfillmentForm
              key={order.fulfillmentStatus}
              orderId={order.id}
              targets={nextFulfillmentStatuses(order)}
            />
          </section>
          <section className="grid gap-1">
            <h2 className="mb-1 text-lg">{m.customer}</h2>
            <p>{order.customerName}</p>
            <p>{order.customerEmail}</p>
            <p>{formatTurkishPhone(order.customerPhone)}</p>
            <Link
              href={`/admin/customers/${order.user.id}`}
              className="underline underline-offset-4"
            >
              {order.user.deletedAt ? m.deletedUser : m.openCustomer}
            </Link>
          </section>
          {order.shippingAddress && (
            <section>
              <h2 className="mb-1 text-lg">{shop.order.shippingAddress}</h2>
              <AddressBlock address={order.shippingAddress} />
            </section>
          )}
          <section>
            <h2 className="mb-1 text-lg">{shop.order.billingAddress}</h2>
            <AddressBlock address={order.billingAddress} />
          </section>
          {order.customerNote && (
            <section>
              <h2 className="mb-1 text-lg">{shop.checkout.note}</h2>
              <p className="whitespace-pre-line">{order.customerNote}</p>
            </section>
          )}
          <section>
            <h2 className="mb-1 text-lg">{m.agreements}</h2>
            <ul className="grid gap-2">
              {order.agreements.map((agreement) => (
                <li key={agreement.id}>
                  {legalDocuments[agreement.document as LegalDocumentKey]?.title[locale] ??
                    agreement.document}
                  <span className="block text-sm text-muted-foreground">
                    {agreement.version}, {format.date(agreement.acceptedAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
