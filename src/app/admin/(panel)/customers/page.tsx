import Link from "next/link";
import { ListFilters } from "@/components/admin/list-filters";
import { getFormatters } from "@/components/admin/money";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Table, Td, Th } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, listCustomers, readListParams } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";

export default async function AdminCustomersPage(props: PageProps<"/admin/customers">) {
  await requireAdminPage();
  const params = await props.searchParams;
  const filters = readListParams(params);
  const [{ customers, total }, m, format] = await Promise.all([
    listCustomers(filters),
    getAdminMessages(),
    getFormatters(),
  ]);
  return (
    <>
      <PageHeader title={m.customers} />
      <ListFilters searchLabel={m.searchCustomers} q={filters.q} />
      {customers.length === 0 ? (
        <p className="border-y py-8 text-muted-foreground">{m.emptyFiltered}</p>
      ) : (
        <Table aria-label={m.customers}>
          <thead>
            <tr>
              <Th>{m.customer}</Th>
              <Th>{m.role}</Th>
              <Th>{m.joined}</Th>
              <Th className="text-right">{m.orderCount}</Th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <tr key={customer.id}>
                <Td>
                  <Link
                    href={`/admin/customers/${customer.id}`}
                    className="font-medium underline underline-offset-4"
                  >
                    {customer.fullName || customer.email}
                  </Link>
                  <span className="block text-sm text-muted-foreground">{customer.email}</span>
                </Td>
                <Td>{m.roles[customer.role]}</Td>
                <Td className="whitespace-nowrap">{format.day(customer.createdAt)}</Td>
                <Td className="text-right">{customer._count.orders}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination
        path="/admin/customers"
        params={params}
        page={filters.page}
        pageCount={Math.ceil(total / ADMIN_PAGE_SIZE)}
      />
      <p className="mt-8 text-sm text-muted-foreground">{m.roleHint}</p>
    </>
  );
}
