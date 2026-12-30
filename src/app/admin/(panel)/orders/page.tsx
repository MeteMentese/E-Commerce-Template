import Link from "next/link";
import {
  FulfillmentStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/account/order-status";
import { ListFilters } from "@/components/admin/list-filters";
import { getFormatters } from "@/components/admin/money";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { Table, Td, Th } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, listAdminOrders, readListParams } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import { getAdminMessages, getMessages } from "@/i18n/server";

export default async function AdminOrdersPage(props: PageProps<"/admin/orders">) {
  await requireAdminPage();
  const params = await props.searchParams;
  const filters = readListParams(params);
  const [{ orders, total }, m, shop, format] = await Promise.all([
    listAdminOrders(filters),
    getAdminMessages(),
    getMessages(),
    getFormatters(),
  ]);
  return (
    <>
      <PageHeader title={m.orders} />
      <ListFilters
        searchLabel={m.searchOrders}
        q={filters.q}
        selects={[
          {
            name: "status",
            label: m.orderStatus,
            value: filters.status,
            options: Object.values(OrderStatus).map((value) => ({
              value,
              label: shop.order.status[value],
            })),
          },
          {
            name: "payment",
            label: m.paymentStatus,
            value: filters.payment,
            options: Object.values(PaymentStatus).map((value) => ({
              value,
              label: shop.order.paymentStatus[value],
            })),
          },
          {
            name: "review",
            label: m.onlyReview,
            value: filters.review ? "1" : "",
            options: [{ value: "1", label: shop.common.yes }],
          },
        ]}
      />
      {orders.length === 0 ? (
        <p className="border-y py-8 text-muted-foreground">{m.emptyFiltered}</p>
      ) : (
        <Table aria-label={m.orders}>
          <thead>
            <tr>
              <Th>{m.order}</Th>
              <Th>{m.date}</Th>
              <Th>{m.customer}</Th>
              <Th>{m.orderStatus}</Th>
              <Th>{m.paymentStatus}</Th>
              <Th>{m.fulfillment}</Th>
              <Th className="text-right">{m.amount}</Th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <Td>
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="font-medium whitespace-nowrap underline underline-offset-4"
                  >
                    {order.number}
                  </Link>
                  {order.needsReview && (
                    <Badge tone="danger" className="ml-2">
                      {m.onlyReview}
                    </Badge>
                  )}
                </Td>
                <Td className="whitespace-nowrap">{format.date(order.createdAt)}</Td>
                <Td>
                  {order.customerName}
                  <span className="block text-sm text-muted-foreground">{order.customerEmail}</span>
                </Td>
                <Td>
                  <OrderStatusBadge status={order.status} />
                </Td>
                <Td>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </Td>
                <Td>
                  <FulfillmentStatusBadge status={order.fulfillmentStatus} />
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {format.money(order.totalMinor, order.currency)}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination
        path="/admin/orders"
        params={params}
        page={filters.page}
        pageCount={Math.ceil(total / ADMIN_PAGE_SIZE)}
      />
    </>
  );
}
