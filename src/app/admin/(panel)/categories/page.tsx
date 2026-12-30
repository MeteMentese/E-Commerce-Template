import { CategoryDialog, DeleteCategoryButton } from "@/components/admin/category-dialog";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { listAdminCategories } from "@/features/admin/queries";
import { requireAdminPage } from "@/features/auth/session";
import { getAdminMessages } from "@/i18n/server";

export default async function AdminCategoriesPage() {
  await requireAdminPage();
  const [categories, m] = await Promise.all([listAdminCategories(), getAdminMessages()]);
  return (
    <>
      <PageHeader title={m.categories}>
        <CategoryDialog category={null} />
      </PageHeader>
      {categories.length === 0 ? (
        <p className="border-y py-8 text-muted-foreground">{m.empty}</p>
      ) : (
        <Table aria-label={m.categories}>
          <thead>
            <tr>
              <Th>{m.name}</Th>
              <Th>{m.slug}</Th>
              <Th className="text-right">{m.position}</Th>
              <Th className="text-right">{m.productCount}</Th>
              <Th>{m.status}</Th>
              <Th>
                <span className="sr-only">{m.actions}</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => (
              <tr key={category.id}>
                <Td className="font-medium">{category.name}</Td>
                <Td>{category.slug}</Td>
                <Td className="text-right">{category.position}</Td>
                <Td className="text-right">{category._count.products}</Td>
                <Td>
                  <Badge tone={category.isActive ? "success" : "neutral"}>
                    {category.isActive ? m.active : m.inactive}
                  </Badge>
                </Td>
                <Td>
                  <div className="flex justify-end gap-4">
                    <CategoryDialog
                      category={{
                        id: category.id,
                        name: category.name,
                        slug: category.slug,
                        description: category.description,
                        position: String(category.position),
                        isActive: category.isActive,
                      }}
                    />
                    <DeleteCategoryButton
                      id={category.id}
                      name={category.name}
                      count={category._count.products}
                    />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
