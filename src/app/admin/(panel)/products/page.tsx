import Link from "next/link";
import { ListFilters } from "@/components/admin/list-filters";
import { getFormatters } from "@/components/admin/money";
import { PageHeader } from "@/components/admin/page-header";
import { ProductStatusButton } from "@/components/admin/product-status-button";
import { ProductImage } from "@/components/products/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Table, Td, Th } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, listAdminProducts, readListParams } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { ProductStatus } from "@/generated/prisma/enums";
import { getAdminMessages } from "@/i18n/server";

export default async function AdminProductsPage(props: PageProps<"/admin/products">) {
  await requireAdminPage();
  const params = await props.searchParams;
  const filters = readListParams(params);
  const [{ products, total }, m, format] = await Promise.all([
    listAdminProducts(filters),
    getAdminMessages(),
    getFormatters(),
  ]);
  return (
    <>
      <PageHeader title={m.products}>
        <Button asChild>
          <Link href="/admin/products/new">{m.newProduct}</Link>
        </Button>
      </PageHeader>
      <ListFilters
        searchLabel={m.search}
        q={filters.q}
        selects={[
          {
            name: "status",
            label: m.status,
            value: filters.status,
            options: Object.values(ProductStatus).map((value) => ({
              value,
              label: m.productStatus[value],
            })),
          },
        ]}
      />
      {products.length === 0 ? (
        <p className="border-y py-8 text-muted-foreground">{m.emptyFiltered}</p>
      ) : (
        <Table aria-label={m.products}>
          <thead>
            <tr>
              <Th>{m.name}</Th>
              <Th>{m.category}</Th>
              <Th>{m.status}</Th>
              <Th className="text-right">{m.stock}</Th>
              <Th className="text-right">{m.price}</Th>
              <Th>
                <span className="sr-only">{m.actions}</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <Td>
                  <div className="flex min-w-60 items-center gap-3">
                    <ProductImage
                      src={product.images[0]?.url}
                      alt=""
                      sizes="48px"
                      className="w-12 shrink-0"
                    />
                    <div>
                      <Link
                        href={`/admin/products/${product.id}`}
                        className="font-medium underline underline-offset-4"
                      >
                        {product.name}
                      </Link>
                      <span className="block text-sm text-muted-foreground">
                        {product.sku}, {m.productType[product.type]}
                      </span>
                    </div>
                  </div>
                </Td>
                <Td>{product.category?.name ?? m.noCategory}</Td>
                <Td>
                  <Badge tone={product.status === "ACTIVE" ? "success" : "neutral"}>
                    {m.productStatus[product.status]}
                  </Badge>
                </Td>
                <Td className="text-right">
                  {product.trackInventory ? format.number(product.stock) : m.unlimited}
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {format.money(product.priceMinor, product.currency)}
                </Td>
                <Td className="text-right">
                  <ProductStatusButton id={product.id} status={product.status} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination
        path="/admin/products"
        params={params}
        page={filters.page}
        pageCount={Math.ceil(total / ADMIN_PAGE_SIZE)}
      />
    </>
  );
}
