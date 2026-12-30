import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/account/order-status";
import { getFormatters } from "@/components/admin/money";
import { Table, Td, Th } from "@/components/ui/table";
import { getCustomer } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";
import { formatTurkishPhone, uuidSchema } from "@/schemas/common";

export default async function AdminCustomerPage(props: PageProps<"/admin/customers/[id]">) {
  await requireAdminPage();
  const id = uuidSchema.safeParse((await props.params).id);
  const customer = id.success ? await getCustomer(id.data) : null;
  if (!customer) notFound();
  const [m, format] = await Promise.all([getAdminMessages(), getFormatters()]);
  return (
    <div className="grid gap-8">
      <div>
        <Link href="/admin/customers" className="underline underline-offset-4">
          {m.customers}
        </Link>
        <h1 className="mt-3 text-3xl">
          {customer.deletedAt ? m.deletedUser : customer.fullName || customer.email}
        </h1>
        {!customer.deletedAt && (
          <p className="mt-2">
            {customer.email}
            {customer.phone && `, ${formatTurkishPhone(customer.phone)}`}
          </p>
        )}
        <p className="mt-1 text-muted-foreground">
          {m.roles[customer.role]}, {m.joined}: {format.day(customer.createdAt)}
        </p>
      </div>
      <section>
        <h2 className="mb-3 text-xl">{m.orders}</h2>
        {customer.orders.length === 0 ? (
          <p className="border-y py-8 text-muted-foreground">{m.empty}</p>
        ) : (
          <Table aria-label={m.orders}>
            <thead>
              <tr>
                <Th>{m.order}</Th>
                <Th>{m.date}</Th>
                <Th>{m.orderStatus}</Th>
                <Th>{m.paymentStatus}</Th>
                <Th className="text-right">{m.amount}</Th>
              </tr>
            </thead>
            <tbody>
              {customer.orders.map((order) => (
                <tr key={order.id}>
                  <Td>
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="underline underline-offset-4"
                    >
                      {order.number}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap">{format.date(order.createdAt)}</Td>
                  <Td>
                    <OrderStatusBadge status={order.status} />
                  </Td>
                  <Td>
                    <PaymentStatusBadge status={order.paymentStatus} />
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    {format.money(order.totalMinor, order.currency)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
    </div>
  );
}
