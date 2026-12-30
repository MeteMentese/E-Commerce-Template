import Link from "next/link";
import { PaymentStatusBadge } from "@/components/account/order-status";
import { Table, Td, Th } from "@/components/ui/table";
import type { PaymentModel } from "@/generated/prisma/models";
import { getAdminMessages, getMessages } from "@/i18n/server";
import { getFormatters } from "./money";

export async function PaymentTable(props: {
  label: string;
  payments: (PaymentModel & { order: { id: string; number: string } })[];
}) {
  const [m, shop, format] = await Promise.all([getAdminMessages(), getMessages(), getFormatters()]);
  return (
    <Table aria-label={props.label}>
      <thead>
        <tr>
          <Th>{m.date}</Th>
          <Th>{m.order}</Th>
          <Th>{m.status}</Th>
          <Th>{m.provider}</Th>
          <Th>{m.reference}</Th>
          <Th className="text-right">{m.amount}</Th>
        </tr>
      </thead>
      <tbody>
        {props.payments.map((payment) => (
          <tr key={payment.id}>
            <Td className="whitespace-nowrap">{format.date(payment.createdAt)}</Td>
            <Td>
              <Link
                href={`/admin/orders/${payment.order.id}`}
                className="whitespace-nowrap underline underline-offset-4"
              >
                {payment.order.number}
              </Link>
            </Td>
            <Td>
              <PaymentStatusBadge status={payment.status} />
              {payment.failureCode && (
                <span className="block text-sm text-muted-foreground">{payment.failureCode}</span>
              )}
            </Td>
            <Td>{payment.provider === "mock" ? shop.order.simulated : payment.provider}</Td>
            <Td className="max-w-48 truncate" title={payment.providerPaymentId ?? undefined}>
              {payment.providerPaymentId ?? ""}
            </Td>
            <Td className="text-right whitespace-nowrap">
              {format.money(payment.amountMinor, payment.currency)}
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
