import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Catalog } from "@/components/products/catalog";
import { getCategoryBySlug } from "@/features/products/queries";

const load = cache(getCategoryBySlug);

export async function generateMetadata(props: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const category = await load((await props.params).slug);
  return category
    ? {
        title: category.name,
        description: category.description,
        alternates: { canonical: `/categories/${category.slug}` },
      }
    : {};
}

export default async function CategoryPage(props: PageProps<"/categories/[slug]">) {
  const category = await load((await props.params).slug);
  if (!category) notFound();
  return (
    <Catalog
      path={`/categories/${category.slug}`}
      params={await props.searchParams}
      title={category.name}
      description={category.description}
      fixedCategory={category.slug}
    />
  );
}
