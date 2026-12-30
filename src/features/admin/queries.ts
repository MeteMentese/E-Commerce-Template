import "server-only";
import { siteConfig } from "@/config/site";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentStatus, ProductStatus } from "@/generated/prisma/enums";
import { getDb } from "@/lib/database/client";
import { toZonedDay } from "@/lib/utils/dates";
import { foldTurkish } from "@/lib/utils/text";

// Callers must have passed requireAdminPage() or requireAdmin().

export const ADMIN_PAGE_SIZE = 20;
type SearchParams = Record<string, string | string[] | undefined>;

export function readListParams(params: SearchParams) {
  const get = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 100) ?? "";
  };
  const page = Number(get("page"));
  return {
    q: get("q"),
    status: get("status"),
    payment: get("payment"),
    review: get("review") === "1",
    page: Number.isInteger(page) && page > 0 && page < 100_000 ? page : 1,
  };
}
export type ListParams = ReturnType<typeof readListParams>;

function pageArgs(page: number) {
  return { skip: (page - 1) * ADMIN_PAGE_SIZE, take: ADMIN_PAGE_SIZE };
}

function oneOf<T extends Record<string, string>>(options: T, value: string): T[keyof T] | null {
  return value in options ? (value as T[keyof T]) : null;
}

export async function getDashboard(days = 30) {
  const db = getDb();
  const since = new Date(Date.now() - (days - 1) * 86_400_000);
  const firstDay = toZonedDay(since);

  // Net revenue: confirmed payments minus completed refunds.
  const [totals] = await db.$queryRaw<{ gross: bigint; refunded: bigint }[]>`
    SELECT COALESCE(SUM("amount_minor"), 0)::bigint AS gross,
           COALESCE(SUM("refunded_minor"), 0)::bigint AS refunded
    FROM "payments"
    WHERE "status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')
      AND "currency" = ${siteConfig.currency}`;
  const daily = await db.$queryRaw<{ day: string; total: bigint; count: bigint }[]>`
    SELECT to_char("paid_at" AT TIME ZONE ${siteConfig.timeZone}, 'YYYY-MM-DD') AS day,
           SUM("amount_minor" - "refunded_minor")::bigint AS total,
           COUNT(*)::bigint AS count
    FROM "payments"
    WHERE "status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')
      AND "currency" = ${siteConfig.currency}
      AND "paid_at" >= ${new Date(since.getTime() - 86_400_000)}
    GROUP BY 1 ORDER BY 1`;

  const [orders, pendingOrders, toShip, needsReview, customers, products, recent, simulated] =
    await Promise.all([
      db.order.count({ where: { confirmedAt: { not: null } } }),
      db.order.count({ where: { status: "PENDING" } }),
      db.order.count({
        where: {
          confirmedAt: { not: null },
          status: { in: ["CONFIRMED", "PROCESSING"] },
          fulfillmentStatus: { in: ["UNFULFILLED", "PROCESSING"] },
        },
      }),
      db.order.count({ where: { needsReview: true } }),
      db.user.count({ where: { role: "CUSTOMER", deletedAt: null } }),
      db.product.count({ where: { status: "ACTIVE" } }),
      db.payment.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { order: { select: { id: true, number: true, customerName: true } } },
      }),
      db.payment.count({ where: { provider: "mock" } }),
    ]);

  const byDay = new Map(daily.map((row) => [row.day, row]));
  const chart: { day: string; totalMinor: number; count: number }[] = [];
  for (let index = 0; index < days; index += 1) {
    const day = new Date(Date.parse(`${firstDay}T12:00:00Z`) + index * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const row = byDay.get(day);
    chart.push({ day, totalMinor: Number(row?.total ?? 0), count: Number(row?.count ?? 0) });
  }
  return {
    revenueMinor: Number((totals?.gross ?? 0n) - (totals?.refunded ?? 0n)),
    refundedMinor: Number(totals?.refunded ?? 0n),
    orders,
    pendingOrders,
    toShip,
    needsReview,
    customers,
    products,
    recent,
    chart,
    hasSimulatedPayments: simulated > 0,
  };
}

export async function listAdminOrders(params: ListParams) {
  const status = oneOf(OrderStatus, params.status);
  const paymentStatus = oneOf(PaymentStatus, params.payment);
  const contains = { contains: params.q, mode: "insensitive" as const };
  const where: Prisma.OrderWhereInput = {
    ...(params.q
      ? { OR: [{ number: contains }, { customerName: contains }, { customerEmail: contains }] }
      : {}),
    ...(status ? { status } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(params.review ? { needsReview: true } : {}),
  };
  const [orders, total] = await Promise.all([
    getDb().order.findMany({ where, orderBy: { createdAt: "desc" }, ...pageArgs(params.page) }),
    getDb().order.count({ where }),
  ]);
  return { orders, total };
}

export function getAdminOrder(id: string) {
  return getDb().order.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, email: true, deletedAt: true } },
      items: { include: { entitlement: true }, orderBy: { id: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
      refunds: { orderBy: { createdAt: "desc" }, include: { requestedBy: true } },
      agreements: true,
    },
  });
}

export async function listAdminProducts(params: ListParams) {
  const status = oneOf(ProductStatus, params.status);
  const where: Prisma.ProductWhereInput = {
    ...(params.q ? { searchText: { contains: foldTurkish(params.q) } } : {}),
    ...(status ? { status } : { status: { not: "ARCHIVED" } }),
  };
  const [products, total] = await Promise.all([
    getDb().product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        category: { select: { name: true } },
        images: { orderBy: { position: "asc" }, take: 1 },
      },
      ...pageArgs(params.page),
    }),
    getDb().product.count({ where }),
  ]);
  return { products, total };
}

export function getAdminProduct(id: string) {
  return getDb().product.findUnique({
    where: { id },
    include: { images: { orderBy: { position: "asc" } } },
  });
}

export function listAdminCategories() {
  return getDb().category.findMany({
    orderBy: [{ position: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
}

export async function listCustomers(params: ListParams) {
  const contains = { contains: params.q, mode: "insensitive" as const };
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    ...(params.q ? { OR: [{ email: contains }, { fullName: contains }] } : {}),
  };
  const [customers, total] = await Promise.all([
    getDb().user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { orders: { where: { confirmedAt: { not: null } } } } } },
      ...pageArgs(params.page),
    }),
    getDb().user.count({ where }),
  ]);
  return { customers, total };
}

export function getCustomer(id: string) {
  return getDb().user.findUnique({
    where: { id },
    include: { orders: { orderBy: { createdAt: "desc" }, take: 50 } },
  });
}

export function listCoupons() {
  return getDb().coupon.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
}

export async function listPayments(params: ListParams) {
  const status = oneOf(PaymentStatus, params.payment);
  const where: Prisma.PaymentWhereInput = {
    ...(status ? { status } : {}),
    ...(params.q
      ? {
          OR: [
            { providerPaymentId: { contains: params.q } },
            { order: { number: { contains: params.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [payments, total] = await Promise.all([
    getDb().payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { order: { select: { id: true, number: true } } },
      ...pageArgs(params.page),
    }),
    getDb().payment.count({ where }),
  ]);
  return { payments, total };
}

export function listRefunds(take = 20) {
  return getDb().refund.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: {
      order: { select: { id: true, number: true } },
      requestedBy: { select: { fullName: true } },
    },
  });
}

export async function listAuditLog(params: ListParams) {
  const [entries, total] = await Promise.all([
    getDb().auditLog.findMany({
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { fullName: true, email: true } } },
      ...pageArgs(params.page),
    }),
    getDb().auditLog.count(),
  ]);
  return { entries, total };
}
