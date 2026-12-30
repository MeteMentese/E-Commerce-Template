import Link from "next/link";
import { FilterPanel } from "@/components/products/filter-panel";
import { ProductGrid } from "@/components/products/product-card";
import { SortSelect } from "@/components/products/sort-select";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { isFeatureEnabled } from "@/config/site";
import { parseProductFilters } from "@/features/products/filters";
import { getCategories, searchProducts } from "@/features/products/queries";
import { getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";

type Params = Record<string, string | string[] | undefined>;

/** Shared by /products and /categories/[slug]. */
export async function Catalog(props: {
  path: string;
  params: Params;
  title: string;
  description?: string;
  fixedCategory?: string;
}) {
  const filters = parseProductFilters({
    ...props.params,
    ...(props.fixedCategory ? { category: props.fixedCategory } : {}),
  });
  const [{ products, total, page, pageCount }, categories, m] = await Promise.all([
    searchProducts(filters),
    getCategories(),
    getMessages(),
  ]);
  const searching = filters.q !== "" && isFeatureEnabled("productSearch");

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl sm:text-4xl">{props.title}</h1>
      {props.description && (
        <p className="mt-3 max-w-prose text-muted-foreground">{props.description}</p>
      )}
      <div className="mt-8 grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-12">
        <FilterPanel
          key={JSON.stringify(filters)}
          action={props.path}
          filters={filters}
          showCategories={!props.fixedCategory}
          categories={categories.map(({ slug, name }) => ({ slug, name }))}
        />
        <div>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <p role="status">
              {searching
                ? fill(m.products.resultsFor, { count: total, query: filters.q })
                : fill(m.products.results, { count: total })}
            </p>
            <SortSelect value={filters.sort} />
          </div>
          {products.length === 0 ? (
            <EmptyState title={m.products.emptyTitle} body={m.products.emptyBody}>
              <Button variant="outline" asChild>
                <Link href={props.path}>{m.products.clear}</Link>
              </Button>
            </EmptyState>
          ) : (
            <>
              <ProductGrid products={products} headingLevel="h2" priorityCount={4} />
              <Pagination
                path={props.path}
                params={props.params}
                page={page}
                pageCount={pageCount}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
