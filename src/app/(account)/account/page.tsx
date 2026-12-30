import Link from "next/link";
import { AddressBlock } from "@/components/account/address-block";
import { OrderList } from "@/components/account/order-list";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUserPage } from "@/features/auth/session";
import { listOrdersForUser } from "@/features/orders/queries";
import { listAddresses } from "@/features/users/service";
import { getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";

export default async function AccountPage() {
  const user = await requireUserPage("/account");
  const [[orders], addresses, m] = await Promise.all([
    listOrdersForUser(user.id, 1, 3),
    listAddresses(user.id),
    getMessages(),
  ]);
  const address = addresses.find((item) => item.isDefault);
  return (
    <div className="grid gap-12">
      <div>
        <h1 className="text-3xl">
          {user.fullName ? fill(m.account.greeting, { name: user.fullName }) : m.account.title}
        </h1>
        <p className="mt-1 text-muted-foreground">{user.email}</p>
      </div>
      <section>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-xl">{m.account.recentOrders}</h2>
          {orders.length > 0 && (
            <Link href="/account/orders" className="underline underline-offset-4">
              {m.account.allOrders}
            </Link>
          )}
        </div>
        {orders.length > 0 ? (
          <OrderList orders={orders} />
        ) : (
          <EmptyState title={m.account.noOrdersTitle} body={m.account.noOrdersBody}>
            <Button asChild>
              <Link href="/products">{m.home.browse}</Link>
            </Button>
          </EmptyState>
        )}
      </section>
      <section className="grid justify-items-start gap-3">
        <h2 className="text-xl">{m.account.defaultAddress}</h2>
        {address ? (
          <AddressBlock address={address} />
        ) : (
          <p className="text-muted-foreground">{m.account.noAddress}</p>
        )}
        <Link href="/account/addresses" className="underline underline-offset-4">
          {m.account.addresses}
        </Link>
      </section>
    </div>
  );
}
