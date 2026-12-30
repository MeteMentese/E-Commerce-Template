import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProductGrid } from "@/components/products/product-card";
import { ProductImage } from "@/components/products/product-image";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { getCategories, getFeaturedProducts, getLatestProducts } from "@/features/products/queries";
import { getLocale, getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";

function Section(props: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="container-page mt-20">
      <div className="mb-7 flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="text-2xl sm:text-3xl">{props.title}</h2>
        {props.action}
      </div>
      {props.children}
    </section>
  );
}

export default async function HomePage() {
  const [locale, m, featured, categories, latest] = await Promise.all([
    getLocale(),
    getMessages(),
    getFeaturedProducts(),
    getCategories(),
    getLatestProducts(8),
  ]);
  const { home } = siteConfig;

  return (
    <>
      <section className="border-b-3 border-shelf-edge bg-shelf">
        <div className="container-page grid items-end gap-8 pt-12 lg:grid-cols-[5fr_7fr] lg:gap-12">
          <div className="grid justify-items-start gap-6 lg:self-center lg:pb-12">
            <h1 className="text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">
              {home.heading[locale]}
            </h1>
            <p className="max-w-md text-lg">{home.body[locale]}</p>
            <Button size="lg" asChild>
              <Link href="/products">{m.home.browse}</Link>
            </Button>
          </div>
          <Image
            src={home.image}
            alt=""
            width={1200}
            height={720}
            preload
            unoptimized={home.image.endsWith(".svg")}
            className="block h-auto w-full"
          />
        </div>
      </section>

      {featured.length > 0 && (
        <Section title={m.home.featured}>
          <ProductGrid products={featured} />
        </Section>
      )}

      {categories.length > 0 && (
        <Section title={m.home.categories}>
          <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((category) => (
              <li key={category.id} className="group relative flex items-end gap-4 border-b pb-4">
                <ProductImage
                  src={category.imageUrl}
                  alt=""
                  sizes="96px"
                  className="w-20 shrink-0"
                />
                <div>
                  <h3 className="text-lg">
                    <Link
                      href={`/categories/${category.slug}`}
                      className="group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0"
                    >
                      {category.name}
                    </Link>
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {fill(m.home.productCount, { count: category._count.products })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {latest.length > 0 && (
        <Section
          title={m.home.latest}
          action={
            <Link href="/products?sort=newest" className="underline underline-offset-4">
              {m.home.viewAll}
            </Link>
          }
        >
          <ProductGrid products={latest} />
        </Section>
      )}
    </>
  );
}
