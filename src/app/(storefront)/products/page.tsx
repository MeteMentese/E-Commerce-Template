import type { Metadata } from "next";
import { Catalog } from "@/components/products/catalog";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).products.title, alternates: { canonical: "/products" } };
}

export default async function ProductsPage(props: PageProps<"/products">) {
  const m = await getMessages();
  return <Catalog path="/products" params={await props.searchParams} title={m.products.title} />;
}
