import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";
import { isFeatureEnabled } from "@/config/site";
import { listAdminCategories } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";

export default async function NewProductPage() {
  await requireAdminPage();
  const [m, categories] = await Promise.all([getAdminMessages(), listAdminCategories()]);
  return (
    <>
      <PageHeader title={m.newProduct} />
      <ProductForm
        product={null}
        categories={categories.map(({ id, name }) => ({ id, name }))}
        types={[
          ...(isFeatureEnabled("physicalProducts") ? (["PHYSICAL"] as const) : []),
          ...(isFeatureEnabled("digitalProducts") ? (["DIGITAL"] as const) : []),
        ]}
      />
    </>
  );
}
