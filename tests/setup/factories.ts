import { randomUUID } from "node:crypto";
import type { UserModel } from "@/generated/prisma/models";
import { addToCart, getCartForUser } from "@/features/cart/service";
import { createCheckout } from "@/features/orders/checkout";
import { getDb } from "@/lib/database/client";
import { setMockOutcome, type MockOutcome } from "@/lib/payments/mock/provider";
import type { CheckoutRequest } from "@/schemas/checkout";

export const context = { ip: "127.0.0.1", ipHash: "test", locale: "tr" as const };

export async function resetDatabase() {
  const tables = await getDb().$queryRaw<{ name: string }[]>`
    SELECT quote_ident(tablename) AS name FROM pg_tables WHERE schemaname = 'public'`;
  await getDb().$executeRawUnsafe(
    `TRUNCATE ${tables.map((table) => table.name).join(", ")} RESTART IDENTITY CASCADE`,
  );
}

let sequence = 0;

export function createUser(role: "CUSTOMER" | "ADMIN" = "CUSTOMER"): Promise<UserModel> {
  sequence += 1;
  return getDb().user.create({
    data: {
      authProvider: "MOCK",
      authId: randomUUID(),
      email: `user${sequence}@example.test`,
      fullName: "Test Kullanıcı",
      role,
    },
  });
}

export function createProduct(
  data: Partial<{
    name: string;
    type: "PHYSICAL" | "DIGITAL";
    priceMinor: number;
    stock: number;
    status: "ACTIVE" | "DRAFT" | "ARCHIVED";
    digitalFileKey: string;
  }> = {},
) {
  sequence += 1;
  const type = data.type ?? "PHYSICAL";
  return getDb().product.create({
    data: {
      slug: `product-${sequence}`,
      sku: `SKU-${sequence}`,
      name: `Product ${sequence}`,
      type,
      status: "ACTIVE",
      priceMinor: 10_000,
      stock: type === "PHYSICAL" ? 10 : 0,
      trackInventory: type === "PHYSICAL",
      ...data,
    },
  });
}

export async function checkoutRequest(
  user: UserModel,
  overrides: Partial<CheckoutRequest> = {},
): Promise<CheckoutRequest> {
  const cart = await getCartForUser(user.id);
  return {
    fullName: "Deniz Yılmaz",
    phone: "+905320000000",
    identityNumber: "",
    billing: {
      city: "İstanbul",
      district: "Kadıköy",
      neighborhood: "Caferağa Mah.",
      line1: "Moda Cad. No: 1",
      postalCode: "34710",
      companyName: "",
      taxOffice: "",
      taxNumber: "",
    },
    shippingSameAsBilling: true,
    shipping: null,
    note: "",
    agreements: { distanceSales: true, preInformation: true },
    idempotencyKey: randomUUID(),
    expectedTotalMinor: cart.totalMinor,
    buyNow: null,
    couponCode: cart.coupon?.code ?? null,
    ...overrides,
  };
}

export async function placeOrder(
  user: UserModel,
  items: { productId: string; quantity: number }[],
  overrides: Partial<CheckoutRequest> = {},
) {
  for (const item of items) await addToCart(user.id, item);
  const { orderId, redirectUrl } = await createCheckout(
    user,
    await checkoutRequest(user, overrides),
    context,
  );
  const payment = await getDb().payment.findFirstOrThrow({ where: { orderId } });
  return { orderId, redirectUrl, payment, token: payment.providerToken ?? "" };
}

export async function payOrder(token: string, outcome: MockOutcome = "SUCCESS") {
  await setMockOutcome(token, outcome);
}

export function getOrder(id: string) {
  return getDb().order.findUniqueOrThrow({
    where: { id },
    include: { items: true, payments: true, refunds: true, reservations: true, redemption: true },
  });
}

export async function stockOf(productId: string) {
  const { stock } = await getDb().product.findUniqueOrThrow({ where: { id: productId } });
  return stock;
}
