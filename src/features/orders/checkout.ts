import "server-only";
import { commerceConfig } from "@/config/commerce";
import { CHECKOUT_AGREEMENTS, legalDocuments, legalDocumentText } from "@/config/legal";
import { isFeatureEnabled, siteConfig, type Locale } from "@/config/site";
import type { Prisma } from "@/generated/prisma/client";
import type { UserModel } from "@/generated/prisma/models";
import { quoteItems } from "@/features/cart/service";
import type { CartItemInput } from "@/features/cart/types";
import { closeOrdersBlockingCheckout } from "@/features/payments/reconcile";
import { cancelUnpaidOrder, lockOrder } from "@/features/payments/settlement";
import { getDb, inTransaction, isUniqueViolation } from "@/lib/database/client";
import { getEnv } from "@/lib/env";
import { getPaymentProvider } from "@/lib/payments/provider";
import { PaymentProviderError, type PaymentAddress } from "@/lib/payments/types";
import { sha256 } from "@/lib/security/hash";
import { logger } from "@/lib/security/logger";
import { AppError } from "@/lib/utils/errors";
import { allocate } from "@/lib/utils/money";
import { formatAddressLines } from "@/schemas/address";
import type { CheckoutRequest } from "@/schemas/checkout";
import { reserveCoupon } from "./coupons";
import { reserveStock } from "./inventory";
import { createOrderNumber } from "./number";
import { calculateTotals } from "./pricing";

export type CheckoutContext = { ip: string; ipHash: string; locale: Locale };
export type CheckoutResult = { orderId: string; redirectUrl: string };

type SnapshotAddress = {
  fullName: string;
  phone: string;
  city: string;
  district: string;
  neighborhood: string;
  line1: string;
  postalCode: string;
  country: string;
};

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  const lastName = parts.pop() ?? "";
  return { firstName: parts.join(" ") || lastName, lastName };
}

function toProviderAddress(address: SnapshotAddress): PaymentAddress {
  return {
    contactName: address.fullName,
    addressLine: formatAddressLines(address).join(", "),
    city: address.city,
    countryName: "Turkey",
    postalCode: address.postalCode,
  };
}

/** The same idempotency key always leads back to the same order. */
async function resumeCheckout(orderId: string): Promise<CheckoutResult> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const order = await getDb().order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    const url = order.payments[0]?.paymentPageUrl;
    if (order.confirmedAt) {
      return { orderId, redirectUrl: `/checkout/success?order=${orderId}` };
    }
    if (order.status === "CANCELLED") throw new AppError("PAYMENT_INIT_FAILED");
    if (url) return { orderId, redirectUrl: url };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new AppError("PAYMENT_INIT_FAILED");
}

export async function createCheckout(
  user: UserModel,
  request: CheckoutRequest,
  context: CheckoutContext,
): Promise<CheckoutResult> {
  const db = getDb();
  const env = getEnv();
  const provider = getPaymentProvider();

  const existing = await db.order.findUnique({
    where: {
      userId_idempotencyKey: { userId: user.id, idempotencyKey: request.idempotencyKey },
    },
    select: { id: true },
  });
  if (existing) return resumeCheckout(existing.id);

  if (!request.buyNow && !isFeatureEnabled("shoppingCart")) throw new AppError("FEATURE_DISABLED");
  if (request.couponCode && !isFeatureEnabled("coupons")) throw new AppError("FEATURE_DISABLED");
  if (provider.requiresIdentityNumber && !request.identityNumber) {
    throw new AppError("IDENTITY_NUMBER_REQUIRED");
  }

  const items: CartItemInput[] = request.buyNow
    ? [request.buyNow]
    : await db.cartItem.findMany({
        where: { cart: { userId: user.id } },
        select: { productId: true, quantity: true },
      });
  if (items.length === 0) throw new AppError("CART_EMPTY");

  await closeOrdersBlockingCheckout({
    userId: user.id,
    productIds: items.map((item) => item.productId),
    idempotencyKey: request.idempotencyKey,
  });

  let created: Awaited<ReturnType<typeof createPendingOrder>>;
  try {
    created = await createPendingOrder(user, request, items, context, provider.name);
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // A parallel submission with the same key won the race.
    const winner = await db.order.findUnique({
      where: {
        userId_idempotencyKey: { userId: user.id, idempotencyKey: request.idempotencyKey },
      },
      select: { id: true },
    });
    if (!winner) throw error;
    return resumeCheckout(winner.id);
  }
  const { order, payment, billing, shipping } = created;

  // The provider is called outside the transaction, so no lock waits on the network.
  try {
    const initialized = await provider.initializePayment({
      conversationId: payment.id,
      basketId: order.id,
      amountMinor: order.totalMinor,
      currency: order.currency,
      locale: context.locale,
      callbackUrl: `${env.APP_URL}/api/payments/${provider.name}/callback`,
      customerId: user.id,
      customerIp: context.ip,
      buyer: {
        ...splitName(request.fullName),
        email: user.email,
        phone: request.phone,
      },
      ...(request.identityNumber ? { identityNumber: request.identityNumber } : {}),
      billingAddress: toProviderAddress(billing),
      ...(shipping ? { shippingAddress: toProviderAddress(shipping) } : {}),
      items: basketLines(order),
    });
    await db.payment.update({
      where: { id: payment.id },
      data: {
        status: "PROCESSING",
        providerToken: initialized.token,
        paymentPageUrl: initialized.paymentPageUrl,
      },
    });
    return { orderId: order.id, redirectUrl: initialized.paymentPageUrl };
  } catch (error) {
    logger.error("payment.initialize_failed", {
      orderId: order.id,
      provider: provider.name,
      providerCode: error instanceof PaymentProviderError ? error.code : undefined,
      error,
    });
    await inTransaction(async (tx) => {
      const locked = await lockOrder(tx, order.id);
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          failureCode: error instanceof PaymentProviderError ? error.code : "INITIALIZE_FAILED",
        },
      });
      await cancelUnpaidOrder(tx, locked, "FAILED");
    });
    throw new AppError("PAYMENT_INIT_FAILED");
  }
}

async function createPendingOrder(
  user: UserModel,
  request: CheckoutRequest,
  items: CartItemInput[],
  context: CheckoutContext,
  providerName: string,
) {
  return inTransaction(async (tx) => {
    // Prices, stock, discounts and shipping all come from the database here.
    const quote = await quoteItems(items, {
      couponCode: request.couponCode,
      userId: user.id,
      client: tx,
    });
    if (quote.lines.length === 0) throw new AppError("CART_EMPTY");
    if (quote.lines.length < new Set(items.map((item) => item.productId)).size) {
      throw new AppError("PRODUCT_UNAVAILABLE");
    }
    for (const line of quote.lines) {
      if (line.issue === "UNAVAILABLE") throw new AppError("PRODUCT_UNAVAILABLE");
      if (line.issue !== null) throw new AppError("INSUFFICIENT_STOCK");
    }
    if (quote.coupon?.error) throw new AppError(quote.coupon.error);
    if (quote.totalMinor < commerceConfig.limits.minOrderTotalMinor) {
      throw new AppError("TOTAL_TOO_LOW");
    }
    if (quote.totalMinor > commerceConfig.limits.maxOrderTotalMinor) {
      throw new AppError("TOTAL_TOO_HIGH");
    }
    // The customer must agree to the amount that will be charged.
    if (quote.totalMinor !== request.expectedTotalMinor) throw new AppError("CART_CHANGED");

    const contact = { fullName: request.fullName, phone: request.phone };
    const { companyName, taxOffice, taxNumber, ...billingFields } = request.billing;
    const billing: SnapshotAddress = {
      ...contact,
      ...billingFields,
      country: siteConfig.country,
    };
    let shipping: SnapshotAddress | null = null;
    if (quote.requiresShipping) {
      if (request.shippingSameAsBilling) shipping = billing;
      else if (request.shipping) shipping = { ...request.shipping, country: siteConfig.country };
      else throw new AppError("SHIPPING_ADDRESS_REQUIRED");
    }

    const totals = calculateTotals({
      lines: quote.lines,
      discountMinor: quote.discountMinor,
      shippingEnabled: isFeatureEnabled("shipping"),
    });
    const products = await tx.product.findMany({
      where: { id: { in: totals.lines.map((line) => line.productId) } },
      include: {
        category: { select: { name: true } },
        images: { orderBy: { position: "asc" }, take: 1 },
      },
    });
    const byId = new Map(products.map((product) => [product.id, product]));

    const order = await tx.order.create({
      data: {
        number: createOrderNumber(),
        userId: user.id,
        idempotencyKey: request.idempotencyKey,
        currency: quote.currency,
        subtotalMinor: totals.subtotalMinor,
        discountMinor: totals.discountMinor,
        shippingMinor: totals.shippingMinor,
        taxMinor: totals.taxMinor,
        taxIncluded: totals.taxIncluded,
        totalMinor: totals.totalMinor,
        couponCode: quote.coupon?.code ?? null,
        requiresShipping: totals.requiresShipping,
        fromCart: !request.buyNow,
        customerName: request.fullName,
        customerEmail: user.email,
        customerPhone: request.phone,
        billingAddress: {
          ...billing,
          ...(companyName ? { companyName, taxOffice, taxNumber } : {}),
        },
        ...(shipping ? { shippingAddress: shipping } : {}),
        customerNote: request.note,
        locale: context.locale,
        expiresAt: new Date(Date.now() + commerceConfig.checkout.reservationMinutes * 60_000),
        items: {
          create: totals.lines.map((line) => {
            const product = byId.get(line.productId);
            if (!product) throw new AppError("PRODUCT_UNAVAILABLE");
            return {
              productId: product.id,
              productName: product.name,
              productSku: product.sku,
              productType: product.type,
              imageUrl: product.images[0]?.url ?? null,
              categoryName: product.category?.name ?? "",
              unitPriceMinor: line.unitPriceMinor,
              quantity: line.quantity,
              subtotalMinor: line.subtotalMinor,
              discountMinor: line.discountMinor,
              totalMinor: line.totalMinor,
            };
          }),
        },
        agreements: {
          create: CHECKOUT_AGREEMENTS.map((key) => ({
            document: key,
            version: legalDocuments[key].version,
            contentHash: sha256(legalDocumentText(key, context.locale)),
            locale: context.locale,
            ipHash: context.ipHash,
          })),
        },
      },
      include: { items: true },
    });

    await reserveStock(
      tx,
      order.id,
      totals.lines.filter((line) => byId.get(line.productId)?.trackInventory),
    );
    if (quote.coupon) {
      await reserveCoupon(tx, {
        code: quote.coupon.code,
        userId: user.id,
        orderId: order.id,
        amountMinor: totals.discountMinor,
      });
    }
    const payment = await tx.payment.create({
      data: {
        orderId: order.id,
        provider: providerName,
        amountMinor: order.totalMinor,
        currency: order.currency,
      },
    });
    return { order, payment, billing, shipping };
  });
}

type OrderWithItems = Prisma.OrderGetPayload<{ include: { items: true } }>;

/** Provider basket whose lines add up to the order total exactly. */
export function basketLines(
  order: Pick<
    OrderWithItems,
    "id" | "items" | "shippingMinor" | "taxMinor" | "taxIncluded" | "totalMinor"
  >,
) {
  const lines = [
    ...order.items.map((item) => ({
      id: item.id,
      name: item.productName,
      category: item.categoryName,
      type: item.productType,
      amountMinor: item.totalMinor,
    })),
    ...(order.shippingMinor > 0
      ? [
          {
            id: `shipping-${order.id}`,
            name: "Kargo",
            category: "Kargo",
            type: "PHYSICAL" as const,
            amountMinor: order.shippingMinor,
          },
        ]
      : []),
  ];
  // With tax-exclusive prices the tax is spread over the lines.
  if (!order.taxIncluded && order.taxMinor > 0) {
    const shares = allocate(
      order.taxMinor,
      lines.map((line) => line.amountMinor),
    );
    lines.forEach((line, index) => (line.amountMinor += shares[index] ?? 0));
  }
  return lines;
}
