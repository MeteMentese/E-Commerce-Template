import Link from "next/link";
import { OrderList } from "@/components/account/order-list";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { requireUserPage } from "@/features/auth/session";
import { listOrdersForUser } from "@/features/orders/queries";
import { getMessages } from "@/i18n/server";

const PAGE_SIZE = 10;

export default async function OrdersPage(props: PageProps<"/account/orders">) {
  const user = await requireUserPage("/account/orders");
  const params = await props.searchParams;
  const requested = Number(params.page);
  const page = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 10_000) : 1;
  const [[orders, total], m] = await Promise.all([
    listOrdersForUser(user.id, page, PAGE_SIZE),
    getMessages(),
  ]);
  return (
    <>
      <h1 className="mb-8 text-3xl">{m.account.orders}</h1>
      {total === 0 ? (
        <EmptyState title={m.account.noOrdersTitle} body={m.account.noOrdersBody}>
          <Button asChild>
            <Link href="/products">{m.home.browse}</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <OrderList orders={orders} />
          <Pagination
            path="/account/orders"
            params={params}
            page={page}
            pageCount={Math.ceil(total / PAGE_SIZE)}
          />
        </>
      )}
    </>
  );
}
