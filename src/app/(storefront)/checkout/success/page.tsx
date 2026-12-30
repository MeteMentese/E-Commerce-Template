import { CircleCheck, Hourglass } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ResultPage } from "@/components/checkout/result-page";
import { StatusPoller } from "@/components/checkout/status-poller";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUserPage } from "@/features/auth/session";
import { getOrderForUser } from "@/features/orders/queries";
import { getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";
import { uuidSchema } from "@/schemas/common";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).result.orderNumber, robots: { index: false } };
}

/**
 * Shows what the database says about the order. Opening this address proves
 * nothing and changes nothing: only settlement can mark an order as paid.
 */
export default async function CheckoutSuccessPage(props: PageProps<"/checkout/success">) {
  const id = uuidSchema.safeParse((await props.searchParams).order);
  if (!id.success) redirect("/account/orders");
  const user = await requireUserPage(`/checkout/success?order=${id.data}`);
  const [order, m] = await Promise.all([getOrderForUser(user.id, id.data), getMessages()]);
  if (!order) notFound();
  const orderLink = (
    <Button asChild>
      <Link href={`/account/orders/${order.id}`}>{m.result.viewOrder}</Link>
    </Button>
  );

  if (!order.confirmedAt) {
    if (order.status === "CANCELLED" && order.paymentStatus !== "SUCCEEDED") {
      redirect(`/checkout/failure?order=${order.id}`);
    }
    const review =
      order.needsReview || order.payments.some((payment) => payment.fraudStatus === "REVIEW");
    return (
      <ResultPage
        Icon={Hourglass}
        tone="neutral"
        title={review ? m.result.reviewTitle : m.result.pendingTitle}
        body={review ? m.result.reviewBody : m.result.pendingBody}
      >
        <StatusPoller orderId={order.id} paymentStatus={order.paymentStatus} />
        <OrderNumber label={m.result.orderNumber} number={order.number} />
        {orderLink}
      </ResultPage>
    );
  }

  return (
    <ResultPage
      Icon={CircleCheck}
      tone="success"
      title={m.result.successTitle}
      body={fill(m.result.successBody, { email: order.customerEmail })}
    >
      <OrderNumber label={m.result.orderNumber} number={order.number} />
      {order.payments.some((payment) => payment.provider === "mock") && (
        <Badge tone="warning">{m.order.simulated}</Badge>
      )}
      <div className="flex flex-wrap gap-3">
        {orderLink}
        {order.items.some((item) => item.productType === "DIGITAL") && (
          <Button variant="outline" asChild>
            <Link href="/account/downloads">{m.result.downloads}</Link>
          </Button>
        )}
      </div>
    </ResultPage>
  );
}

function OrderNumber({ label, number }: { label: string; number: string }) {
  return (
    <p>
      {label}: <strong data-testid="order-number">{number}</strong>
    </p>
  );
}
