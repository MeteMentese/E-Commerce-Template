import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Availability } from "@/components/products/availability";
import { Price } from "@/components/products/price";
import { ProductGrid } from "@/components/products/product-card";
import { ProductGallery } from "@/components/products/product-gallery";
import { PurchasePanel } from "@/components/products/purchase-panel";
import { commerceConfig } from "@/config/commerce";
import { isFeatureEnabled } from "@/config/site";
import { maxQuantityFor } from "@/features/cart/rules";
import { getProductBySlug, getRelatedProducts } from "@/features/products/queries";
import { getMessages } from "@/i18n/server";

const load = cache(getProductBySlug);

export async function generateMetadata(props: PageProps<"/products/[slug]">): Promise<Metadata> {
  const product = await load((await props.params).slug);
  if (!product) return {};
  const image = product.images[0]?.url;
  return {
    title: product.name,
    description: product.summary,
    alternates: { canonical: `/products/${product.slug}` },
    ...(image && !image.endsWith(".svg") ? { openGraph: { images: [image] } } : {}),
  };
}

export default async function ProductPage(props: PageProps<"/products/[slug]">) {
  const product = await load((await props.params).slug);
  if (!product) notFound();
  const [m, related] = await Promise.all([getMessages(), getRelatedProducts(product)]);

  return (
    <div className="container-page py-8">
      {product.category && (
        <Link
          href={`/categories/${product.category.slug}`}
          className="mb-6 inline-block underline-offset-4 hover:underline"
        >
          {product.category.name}
        </Link>
      )}
      <div className="grid gap-10 lg:grid-cols-[7fr_5fr] lg:gap-16">
        <ProductGallery images={product.images} name={product.name} />
        <div className="grid content-start gap-6">
          <div className="grid gap-3">
            <h1 className="text-3xl sm:text-4xl">{product.name}</h1>
            <p className="text-lg">{product.summary}</p>
          </div>
          <div className="grid gap-1 border-y py-5">
            <Price
              minor={product.priceMinor}
              compareAtMinor={product.compareAtMinor}
              currency={product.currency}
              className="text-3xl"
            />
            {commerceConfig.tax.mode !== "none" && (
              <p className="text-sm text-muted-foreground">
                {commerceConfig.tax.mode === "included"
                  ? m.products.taxIncluded
                  : m.products.taxExcluded}
              </p>
            )}
            <div className="mt-2 grid">
              <Availability product={product} />
              {product.type === "DIGITAL" && (
                <span className="text-sm text-muted-foreground">{m.products.instantAccess}</span>
              )}
            </div>
          </div>
          <PurchasePanel
            productId={product.id}
            maxQuantity={maxQuantityFor(product)}
            cartEnabled={isFeatureEnabled("shoppingCart")}
          />
          {product.description && (
            <section className="mt-2">
              <h2 className="mb-2 text-xl">{m.products.description}</h2>
              <p className="max-w-prose leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            </section>
          )}
          <p className="text-sm text-muted-foreground">
            {m.products.sku}: {product.sku}
          </p>
        </div>
      </div>
      {related.length > 0 && (
        <section className="mt-20">
          <h2 className="mb-7 text-2xl">{m.products.related}</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
