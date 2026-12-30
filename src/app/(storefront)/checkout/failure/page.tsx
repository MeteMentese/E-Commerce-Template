import { CircleX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ResultPage } from "@/components/checkout/result-page";
import { Button } from "@/components/ui/button";
import { requireUserPage } from "@/features/auth/session";
import { getOrderForUser } from "@/features/orders/queries";
import { getMessages } from "@/i18n/server";
import { uuidSchema } from "@/schemas/common";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).result.failureTitle, robots: { index: false } };
}

export default async function CheckoutFailurePage(props: PageProps<"/checkout/failure">) {
  const m = await getMessages();
  const id = uuidSchema.safeParse((await props.searchParams).order);
  // "Your card was not charged" is only said about an order known to have failed.
  let knownFailure = false;
  let retry = "/cart";
  if (id.success) {
    const user = await requireUserPage(`/checkout/failure?order=${id.data}`);
    const order = await getOrderForUser(user.id, id.data);
    if (order?.confirmedAt) redirect(`/checkout/success?order=${order.id}`);
    knownFailure = order?.paymentStatus === "FAILED" || order?.paymentStatus === "CANCELLED";
    const item = order?.items[0];
    if (order && !order.fromCart && item?.productId) {
      retry = `/checkout?product=${item.productId}&quantity=${item.quantity}`;
    }
  }
  return (
    <ResultPage
      Icon={CircleX}
      tone="error"
      title={m.result.failureTitle}
      body={knownFailure ? m.result.failureBody : m.result.failureUnknown}
    >
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href={retry}>{m.result.retry}</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/account/orders">{m.result.orders}</Link>
        </Button>
      </div>
    </ResultPage>
  );
}
