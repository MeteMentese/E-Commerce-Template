import Link from "next/link";
import { getFormatters } from "@/components/admin/money";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentTable } from "@/components/admin/payment-table";
import { SalesChart } from "@/components/admin/sales-chart";
import { Alert } from "@/components/ui/alert";
import { getDashboard } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";

export default async function AdminDashboardPage() {
  await requireAdminPage();
  const [data, m, format] = await Promise.all([
    getDashboard(),
    getAdminMessages(),
    getFormatters(),
  ]);
  const stat = (label: string, value: number, href: string) => (
    <div className="relative border-b py-3 hover:bg-muted">
      <dt className="text-muted-foreground">
        <Link href={href} className="after:absolute after:inset-0">
          {label}
        </Link>
      </dt>
      <dd className="text-2xl font-semibold">{format.number(value)}</dd>
    </div>
  );
  return (
    <div className="grid gap-12">
      <div className="grid gap-4">
        <PageHeader title={m.dashboard} />
        {data.hasSimulatedPayments && <Alert tone="warning">{m.simulatedData}</Alert>}
        {data.needsReview > 0 && (
          <Alert tone="error" title={fill(m.needsReview, { count: data.needsReview })}>
            <Link href="/admin/orders?review=1" className="underline underline-offset-4">
              {m.reviewLink}
            </Link>
          </Alert>
        )}
        <div className="grid gap-x-12 gap-y-6 xl:grid-cols-[minmax(16rem,1fr)_2fr]">
          <div>
            <p className="text-muted-foreground">{m.revenue}</p>
            <p className="text-4xl font-semibold" data-testid="revenue">
              {format.money(data.revenueMinor)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{m.revenueHint}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-8 sm:grid-cols-3">
            {stat(m.toShip, data.toShip, "/admin/orders?status=CONFIRMED")}
            {stat(m.pendingOrders, data.pendingOrders, "/admin/orders?status=PENDING")}
            {stat(m.confirmedOrders, data.orders, "/admin/orders")}
            {stat(m.totalCustomers, data.customers, "/admin/customers")}
            {stat(m.activeProducts, data.products, "/admin/products?status=ACTIVE")}
          </dl>
        </div>
      </div>
      <section>
        <h2 className="mb-6 text-xl">{m.salesChart}</h2>
        <SalesChart data={data.chart} />
      </section>
      <section>
        <h2 className="mb-3 text-xl">{m.recentPayments}</h2>
        {data.recent.length > 0 ? (
          <PaymentTable label={m.recentPayments} payments={data.recent} />
        ) : (
          <p className="text-muted-foreground">{m.empty}</p>
        )}
      </section>
    </div>
  );
}
