import Link from "next/link";
import { RefundStatusBadge } from "@/components/account/order-status";
import { ListFilters } from "@/components/admin/list-filters";
import { getFormatters } from "@/components/admin/money";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentTable } from "@/components/admin/payment-table";
import { Pagination } from "@/components/ui/pagination";
import { Table, Td, Th } from "@/components/ui/table";
import {
  ADMIN_PAGE_SIZE,
  listPayments,
  listRefunds,
  readListParams,
} from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { PaymentStatus } from "@/generated/prisma/enums";
import { getAdminMessages, getMessages } from "@/i18n/server";

export default async function AdminPaymentsPage(props: PageProps<"/admin/payments">) {
  await requireAdminPage();
  const params = await props.searchParams;
  const filters = readListParams(params);
  const [{ payments, total }, refunds, m, shop, format] = await Promise.all([
    listPayments(filters),
    listRefunds(),
    getAdminMessages(),
    getMessages(),
    getFormatters(),
  ]);
  return (
    <>
      <PageHeader title={m.payments} />
      <ListFilters
        searchLabel={m.searchPayments}
        q={filters.q}
        selects={[
          {
            name: "payment",
            label: m.paymentStatus,
            value: filters.payment,
            options: Object.values(PaymentStatus).map((value) => ({
              value,
              label: shop.order.paymentStatus[value],
            })),
          },
        ]}
      />
      {payments.length > 0 ? (
        <PaymentTable label={m.payments} payments={payments} />
      ) : (
        <p className="border-y py-8 text-muted-foreground">{m.emptyFiltered}</p>
      )}
      <Pagination
        path="/admin/payments"
        params={params}
        page={filters.page}
        pageCount={Math.ceil(total / ADMIN_PAGE_SIZE)}
      />
      <section className="mt-14">
        <h2 className="mb-3 text-xl">{m.refundHistory}</h2>
        {refunds.length === 0 ? (
          <p className="border-y py-8 text-muted-foreground">{m.empty}</p>
        ) : (
          <Table aria-label={m.refundHistory}>
            <thead>
              <tr>
                <Th>{m.date}</Th>
                <Th>{m.order}</Th>
                <Th>{m.status}</Th>
                <Th>{m.requestedBy}</Th>
                <Th>{m.refundReason}</Th>
                <Th className="text-right">{m.amount}</Th>
              </tr>
            </thead>
            <tbody>
              {refunds.map((refund) => (
                <tr key={refund.id}>
                  <Td className="whitespace-nowrap">{format.date(refund.createdAt)}</Td>
                  <Td>
                    <Link
                      href={`/admin/orders/${refund.order.id}`}
                      className="whitespace-nowrap underline underline-offset-4"
                    >
                      {refund.order.number}
                    </Link>
                  </Td>
                  <Td>
                    <RefundStatusBadge status={refund.status} />
                  </Td>
                  <Td>{refund.requestedBy?.fullName}</Td>
                  <Td>{refund.reason}</Td>
                  <Td className="text-right whitespace-nowrap">
                    {format.money(refund.amountMinor, refund.currency)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
    </>
  );
}
