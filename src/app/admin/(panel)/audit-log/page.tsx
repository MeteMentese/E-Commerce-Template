import { getFormatters } from "@/components/admin/money";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Table, Td, Th } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, listAuditLog, readListParams } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";

export default async function AuditLogPage(props: PageProps<"/admin/audit-log">) {
  await requireAdminPage();
  const params = await props.searchParams;
  const filters = readListParams(params);
  const [{ entries, total }, m, format] = await Promise.all([
    listAuditLog(filters),
    getAdminMessages(),
    getFormatters(),
  ]);
  return (
    <>
      <PageHeader title={m.audit} />
      {entries.length === 0 ? (
        <p className="border-y py-8 text-muted-foreground">{m.empty}</p>
      ) : (
        <Table aria-label={m.audit}>
          <thead>
            <tr>
              <Th>{m.date}</Th>
              <Th>{m.actor}</Th>
              <Th>{m.action}</Th>
              <Th>{m.record}</Th>
              <Th>{m.details}</Th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <Td className="whitespace-nowrap">{format.date(entry.createdAt)}</Td>
                <Td>{entry.actor ? entry.actor.fullName || entry.actor.email : m.system}</Td>
                <Td>{entry.action}</Td>
                <Td className="text-sm">
                  {entry.entityType}
                  <span className="block text-muted-foreground">{entry.entityId}</span>
                </Td>
                <Td className="max-w-80 text-sm break-words">
                  {Object.entries(entry.metadata as Record<string, unknown>)
                    .map(([key, value]) => `${key}: ${String(value)}`)
                    .join(", ")}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination
        path="/admin/audit-log"
        params={params}
        page={filters.page}
        pageCount={Math.ceil(total / ADMIN_PAGE_SIZE)}
      />
    </>
  );
}
