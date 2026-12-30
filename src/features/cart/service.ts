import "server-only";
import { commerceConfig } from "@/config/commerce";
import { isFeatureEnabled, siteConfig } from "@/config/site";
import type { ProductModel } from "@/generated/prisma/models";
import { evaluateCoupon } from "@/features/orders/discounts";
import { calculateTotals, sumLines } from "@/features/orders/pricing";
import { getDb, inTransaction, type Tx } from "@/lib/database/client";
import { AppError, type ErrorCode } from "@/lib/utils/errors";
import { clampQuantity, maxQuantityFor, mergeQuantity } from "./rules";
import { EMPTY_CART, type CartItemInput, type CartLine, type CartView } from "./types";

type Client = Tx | ReturnType<typeof getDb>;

export function isPurchasable(
  product: Pick<ProductModel, "status" | "type" | "currency"> & {
    category?: { isActive: boolean } | null;
  },
) {
  if (product.status !== "ACTIVE" || product.currency !== siteConfig.currency) return false;
  if (product.category && !product.category.isActive) return false;
  return isFeatureEnabled(product.type === "PHYSICAL" ? "physicalProducts" : "digitalProducts");
}

export function normalizeCouponCode(code: string): string {
  return code.trim().toLocaleUpperCase("en-US");
}

export async function countCustomerUses(client: Client, couponId: string, userId: string) {
  return client.couponRedemption.count({
    where: { couponId, userId, status: { in: ["RESERVED", "REDEEMED"] } },
  });
}

async function resolveCoupon(
  client: Client,
  code: string,
  subtotalMinor: number,
  userId: string | null,
): Promise<{ discountMinor: number; error: ErrorCode | null }> {
  if (!isFeatureEnabled("coupons")) return { discountMinor: 0, error: "FEATURE_DISABLED" };
  const coupon = await client.coupon.findUnique({ where: { code: normalizeCouponCode(code) } });
  if (!coupon) return { discountMinor: 0, error: "COUPON_NOT_FOUND" };
  const customerUses = userId ? await countCustomerUses(client, coupon.id, userId) : 0;
  const result = evaluateCoupon(coupon, { subtotalMinor, customerUses });
  return result.ok
    ? { discountMinor: result.discountMinor, error: null }
    : { discountMinor: 0, error: result.code };
}

/** Prices a list of products from the database. The caller supplies only ids and quantities. */
export async function quoteItems(
  items: CartItemInput[],
  options: { couponCode?: string | null; userId?: string | null; client?: Client } = {},
): Promise<CartView> {
  const client = options.client ?? getDb();
  const wanted = new Map<string, number>();
  for (const { productId, quantity } of items.slice(0, commerceConfig.limits.maxDistinctItems)) {
    wanted.set(productId, Math.max(wanted.get(productId) ?? 0, quantity));
  }
  if (wanted.size === 0) return EMPTY_CART;

  const products = await client.product.findMany({
    where: { id: { in: [...wanted.keys()] } },
    include: {
      category: { select: { isActive: true } },
      images: { orderBy: { position: "asc" }, take: 1 },
    },
  });
  const byId = new Map(products.map((product) => [product.id, product]));

  const lines: CartLine[] = [];
  for (const [productId, requested] of wanted) {
    const product = byId.get(productId);
    if (!product) continue;
    const max = maxQuantityFor(product);
    const available = isPurchasable(product);
    const quantity = clampQuantity(requested, max);
    lines.push({
      productId,
      slug: product.slug,
      name: product.name,
      type: product.type,
      imageUrl: product.images[0]?.url ?? null,
      imageAlt: product.images[0]?.alt || product.name,
      unitPriceMinor: product.priceMinor,
      quantity: available && max > 0 ? quantity : requested,
      maxQuantity: max,
      totalMinor: product.priceMinor * quantity,
      issue: !available
        ? "UNAVAILABLE"
        : max === 0
          ? "OUT_OF_STOCK"
          : quantity < requested
            ? "QUANTITY_REDUCED"
            : null,
    });
  }

  const buyable = lines.filter((l) => l.issue === null || l.issue === "QUANTITY_REDUCED");
  const pricingLines = buyable.map(({ productId, type, unitPriceMinor, quantity }) => ({
    productId,
    type,
    unitPriceMinor,
    quantity,
  }));

  const coupon =
    options.couponCode && pricingLines.length > 0
      ? {
          code: normalizeCouponCode(options.couponCode),
          ...(await resolveCoupon(
            client,
            options.couponCode,
            sumLines(pricingLines),
            options.userId ?? null,
          )),
        }
      : null;

  const totals = calculateTotals({
    lines: pricingLines,
    discountMinor: coupon?.discountMinor ?? 0,
    shippingEnabled: isFeatureEnabled("shipping"),
  });

  return {
    currency: siteConfig.currency,
    lines,
    itemCount: buyable.reduce((sum, line) => sum + line.quantity, 0),
    subtotalMinor: totals.subtotalMinor,
    discountMinor: totals.discountMinor,
    shippingMinor: totals.shippingMinor,
    taxMinor: totals.taxMinor,
    taxIncluded: totals.taxIncluded,
    totalMinor: totals.totalMinor,
    requiresShipping: totals.requiresShipping,
    coupon: coupon && { code: coupon.code, error: coupon.error },
    canCheckout: buyable.length > 0 && lines.every((line) => line.issue === null),
  };
}

export async function getCartForUser(userId: string): Promise<CartView> {
  const cart = await getDb().cart.findUnique({
    where: { userId },
    include: { items: { orderBy: { createdAt: "asc" } } },
  });
  if (!cart) return EMPTY_CART;
  return quoteItems(cart.items, { couponCode: cart.couponCode, userId });
}

function assertCartEnabled() {
  if (!isFeatureEnabled("shoppingCart")) throw new AppError("FEATURE_DISABLED");
}

async function loadPurchasable(client: Client, productId: string) {
  const product = await client.product.findUnique({
    where: { id: productId },
    include: { category: { select: { isActive: true } } },
  });
  if (!product || !isPurchasable(product)) throw new AppError("PRODUCT_UNAVAILABLE");
  return product;
}

/** Locks the cart row so two tabs cannot both slip past the limits. */
async function lockCart(tx: Tx, userId: string) {
  const cart = await tx.cart.upsert({ where: { userId }, create: { userId }, update: {} });
  await tx.$queryRaw`SELECT 1 FROM "carts" WHERE "id" = ${cart.id}::uuid FOR UPDATE`;
  return cart;
}

export async function addToCart(userId: string, item: CartItemInput) {
  assertCartEnabled();
  await inTransaction(async (tx) => {
    const product = await loadPurchasable(tx, item.productId);
    const max = maxQuantityFor(product);
    if (max === 0) throw new AppError("INSUFFICIENT_STOCK");
    const cart = await lockCart(tx, userId);
    const key = { cartId_productId: { cartId: cart.id, productId: product.id } };
    const existing = await tx.cartItem.findUnique({ where: key });
    if (!existing) {
      const count = await tx.cartItem.count({ where: { cartId: cart.id } });
      if (count >= commerceConfig.limits.maxDistinctItems) throw new AppError("CART_LIMIT");
    }
    const quantity = clampQuantity((existing?.quantity ?? 0) + item.quantity, max);
    await tx.cartItem.upsert({
      where: key,
      create: { cartId: cart.id, productId: product.id, quantity },
      update: { quantity },
    });
  });
  return getCartForUser(userId);
}

export async function setCartQuantity(userId: string, item: CartItemInput) {
  assertCartEnabled();
  if (item.quantity <= 0) return removeFromCart(userId, item.productId);
  await inTransaction(async (tx) => {
    const product = await loadPurchasable(tx, item.productId);
    const quantity = clampQuantity(item.quantity, maxQuantityFor(product));
    if (quantity === 0) throw new AppError("INSUFFICIENT_STOCK");
    await tx.cartItem.updateMany({
      where: { productId: item.productId, cart: { userId } },
      data: { quantity },
    });
  });
  return getCartForUser(userId);
}

export async function removeFromCart(userId: string, productId: string) {
  await getDb().cartItem.deleteMany({ where: { productId, cart: { userId } } });
  return getCartForUser(userId);
}

export async function clearCart(userId: string) {
  await getDb().cart.deleteMany({ where: { userId } });
  return EMPTY_CART;
}

export async function setCartCoupon(userId: string, code: string | null) {
  if (code !== null && !isFeatureEnabled("coupons")) throw new AppError("FEATURE_DISABLED");
  if (code !== null) {
    const cart = await getDb().cart.findUnique({ where: { userId }, include: { items: true } });
    if (!cart || cart.items.length === 0) throw new AppError("CART_EMPTY");
    const quote = await quoteItems(cart.items, { couponCode: code, userId });
    if (quote.coupon?.error) throw new AppError(quote.coupon.error);
  }
  await getDb().cart.updateMany({
    where: { userId },
    data: { couponCode: code === null ? null : normalizeCouponCode(code) },
  });
  return getCartForUser(userId);
}

/** See mergeQuantity for the rule. Unavailable products are dropped. */
export async function mergeGuestCart(userId: string, items: CartItemInput[]) {
  assertCartEnabled();
  const limited = items.slice(0, commerceConfig.limits.maxDistinctItems);
  await inTransaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    const existing = new Map(
      (await tx.cartItem.findMany({ where: { cartId: cart.id } })).map((i) => [i.productId, i]),
    );
    const products = await tx.product.findMany({
      where: { id: { in: limited.map((item) => item.productId) } },
      include: { category: { select: { isActive: true } } },
    });
    for (const product of products) {
      if (!isPurchasable(product)) continue;
      if (!existing.has(product.id) && existing.size >= commerceConfig.limits.maxDistinctItems) {
        continue;
      }
      const guest = Math.max(
        ...limited.filter((item) => item.productId === product.id).map((item) => item.quantity),
      );
      const quantity = mergeQuantity(
        existing.get(product.id)?.quantity ?? 0,
        guest,
        maxQuantityFor(product),
      );
      if (quantity === 0) continue;
      const item = await tx.cartItem.upsert({
        where: { cartId_productId: { cartId: cart.id, productId: product.id } },
        create: { cartId: cart.id, productId: product.id, quantity },
        update: { quantity },
      });
      existing.set(product.id, item);
    }
  });
  return getCartForUser(userId);
}
