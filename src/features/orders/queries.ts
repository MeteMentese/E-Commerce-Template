import "server-only";
import { getDb } from "@/lib/database/client";

/** Every query here takes the verified user's id and filters by it. */
export function listOrdersForUser(userId: string, page = 1, pageSize = 10) {
  const where = { userId };
  return Promise.all([
    getDb().order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        items: { select: { id: true, productName: true, quantity: true, imageUrl: true } },
      },
    }),
    getDb().order.count({ where }),
  ]);
}

export function getOrderForUser(userId: string, orderId: string) {
  return getDb().order.findFirst({
    where: { id: orderId, userId },
    include: {
      items: { include: { entitlement: true }, orderBy: { id: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
      refunds: { orderBy: { createdAt: "desc" } },
    },
  });
}

export function getOrderStatusForUser(userId: string, orderId: string) {
  return getDb().order.findFirst({
    where: { id: orderId, userId },
    select: { id: true, number: true, status: true, paymentStatus: true, needsReview: true },
  });
}

export function listDownloadsForUser(userId: string) {
  return getDb().entitlement.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      product: { select: { name: true, digitalFileKey: true, digitalFileName: true } },
      orderItem: {
        select: { productName: true, orderId: true, order: { select: { number: true } } },
      },
    },
  });
}
