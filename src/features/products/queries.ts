import "server-only";
import { commerceConfig } from "@/config/commerce";
import { isFeatureEnabled, siteConfig } from "@/config/site";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/database/client";
import { foldTurkish } from "@/lib/utils/text";
import type { ProductFilters } from "./filters";

const cardSelect = {
  id: true,
  slug: true,
  name: true,
  summary: true,
  type: true,
  priceMinor: true,
  compareAtMinor: true,
  currency: true,
  trackInventory: true,
  stock: true,
  images: { select: { url: true, alt: true }, orderBy: { position: "asc" }, take: 1 },
} satisfies Prisma.ProductSelect;

export type ProductCardData = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

/** What the public may see: active, in an active category, of an enabled type. */
export function visibleProducts(): Prisma.ProductWhereInput {
  const types = [
    ...(isFeatureEnabled("physicalProducts") ? (["PHYSICAL"] as const) : []),
    ...(isFeatureEnabled("digitalProducts") ? (["DIGITAL"] as const) : []),
  ];
  return {
    status: "ACTIVE",
    currency: siteConfig.currency,
    type: { in: types },
    OR: [{ categoryId: null }, { category: { isActive: true } }],
  };
}

export async function searchProducts(filters: ProductFilters) {
  const { pageSize } = commerceConfig.catalog;
  const terms =
    filters.q && isFeatureEnabled("productSearch")
      ? foldTurkish(filters.q).split(" ").filter(Boolean).slice(0, 6)
      : [];
  const where: Prisma.ProductWhereInput = {
    AND: [
      visibleProducts(),
      ...terms.map((term) => ({ searchText: { contains: term } })),
      ...(filters.category ? [{ category: { slug: filters.category } }] : []),
      ...(filters.minMinor !== null ? [{ priceMinor: { gte: filters.minMinor } }] : []),
      ...(filters.maxMinor !== null ? [{ priceMinor: { lte: filters.maxMinor } }] : []),
      ...(filters.inStock ? [{ OR: [{ trackInventory: false }, { stock: { gt: 0 } }] }] : []),
    ],
  };
  const orderBy: Prisma.ProductOrderByWithRelationInput[] = {
    featured: [{ isFeatured: "desc" as const }, { createdAt: "desc" as const }],
    newest: [{ createdAt: "desc" as const }],
    "price-asc": [{ priceMinor: "asc" as const }],
    "price-desc": [{ priceMinor: "desc" as const }],
    name: [{ name: "asc" as const }],
  }[filters.sort];

  const total = await getDb().product.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(filters.page, pageCount);
  const products = await getDb().product.findMany({
    where,
    select: cardSelect,
    orderBy: [...orderBy, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { products, total, page, pageCount };
}

export function getFeaturedProducts() {
  return getDb().product.findMany({
    where: { AND: [visibleProducts(), { isFeatured: true }] },
    select: cardSelect,
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: commerceConfig.catalog.featuredCount,
  });
}

export function getLatestProducts(take: number) {
  return getDb().product.findMany({
    where: { AND: [visibleProducts(), { isFeatured: false }] },
    select: cardSelect,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take,
  });
}

export function getProductBySlug(slug: string) {
  return getDb().product.findFirst({
    where: { AND: [visibleProducts(), { slug }] },
    // The storage key of a digital product must never reach a page.
    omit: { digitalFileKey: true },
    include: {
      images: { orderBy: { position: "asc" } },
      category: { select: { name: true, slug: true } },
    },
  });
}

export function getRelatedProducts(product: { id: string; categoryId: string | null }) {
  if (!product.categoryId) return Promise.resolve([]);
  return getDb().product.findMany({
    where: {
      AND: [visibleProducts(), { categoryId: product.categoryId, id: { not: product.id } }],
    },
    select: cardSelect,
    orderBy: { createdAt: "desc" },
    take: 4,
  });
}

export async function getCategories() {
  const categories = await getDb().category.findMany({
    where: { isActive: true, products: { some: visibleProducts() } },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: { where: visibleProducts() } } } },
  });
  return categories;
}

export function getCategoryBySlug(slug: string) {
  return getDb().category.findFirst({ where: { slug, isActive: true } });
}
