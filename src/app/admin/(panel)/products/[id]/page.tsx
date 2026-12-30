import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";
import { isFeatureEnabled } from "@/config/site";
import { getAdminProduct, listAdminCategories } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";
import { minorToDecimal } from "@/lib/utils/money";
import { uuidSchema } from "@/schemas/common";

const toInput = (minor: number | null) =>
  minor === null ? "" : minorToDecimal(minor).replace(".", ",");

export default async function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  await requireAdminPage();
  const id = uuidSchema.safeParse((await props.params).id);
  const [product, categories, m] = await Promise.all([
    id.success ? getAdminProduct(id.data) : null,
    listAdminCategories(),
    getAdminMessages(),
  ]);
  if (!product) notFound();
  return (
    <>
      <PageHeader title={m.editProduct} />
      <ProductForm
        key={product.updatedAt.toISOString()}
        categories={categories.map(({ id: value, name }) => ({ id: value, name }))}
        types={[
          ...(isFeatureEnabled("physicalProducts") ? (["PHYSICAL"] as const) : []),
          ...(isFeatureEnabled("digitalProducts") ? (["DIGITAL"] as const) : []),
        ]}
        product={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          sku: product.sku,
          summary: product.summary,
          description: product.description,
          type: product.type,
          status: product.status,
          categoryId: product.categoryId ?? "",
          price: toInput(product.priceMinor),
          compareAt: toInput(product.compareAtMinor),
          trackInventory: product.trackInventory,
          loadedStock: product.stock,
          stock: String(product.stock),
          isFeatured: product.isFeatured,
          digitalFileKey: product.digitalFileKey ?? "",
          digitalFileName: product.digitalFileName ?? "",
          images: product.images.map(({ url, alt }) => ({ url, alt })),
        }}
      />
    </>
  );
}
