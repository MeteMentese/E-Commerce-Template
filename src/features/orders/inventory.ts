import "server-only";
import type { Tx } from "@/lib/database/client";
import { AppError } from "@/lib/utils/errors";

/** Rows are always touched in the same order, so concurrent orders cannot deadlock. */
function sorted<T extends { productId: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.productId.localeCompare(b.productId));
}

/**
 * Takes stock with a conditional UPDATE. Two customers racing for the last unit
 * cannot both succeed, and the CHECK (stock >= 0) constraint backs this up.
 */
async function takeStock(tx: Tx, item: { productId: string; quantity: number }) {
  const taken = await tx.product.updateMany({
    where: { id: item.productId, stock: { gte: item.quantity } },
    data: { stock: { decrement: item.quantity } },
  });
  return taken.count === 1;
}

export async function reserveStock(
  tx: Tx,
  orderId: string,
  items: { productId: string; quantity: number }[],
) {
  for (const item of sorted(items)) {
    if (!(await takeStock(tx, item))) throw new AppError("INSUFFICIENT_STOCK");
    await tx.stockReservation.create({
      data: { orderId, productId: item.productId, quantity: item.quantity },
    });
  }
}

/** Gives reserved units back. Safe to call more than once. */
export async function releaseStock(tx: Tx, orderId: string) {
  const reservations = await tx.stockReservation.findMany({
    where: { orderId, status: "ACTIVE" },
  });
  for (const reservation of sorted(reservations)) {
    const changed = await tx.stockReservation.updateMany({
      where: { id: reservation.id, status: "ACTIVE" },
      data: { status: "RELEASED" },
    });
    if (changed.count === 1) {
      await tx.product.update({
        where: { id: reservation.productId },
        data: { stock: { increment: reservation.quantity } },
      });
    }
  }
}

/**
 * Turns the reservations of a paid order into a sale. When the reservation was
 * already released (late payment) the stock is taken again. Returns false,
 * changing nothing, when any product can no longer be supplied.
 */
export async function commitStock(tx: Tx, orderId: string): Promise<boolean> {
  const reservations = sorted(await tx.stockReservation.findMany({ where: { orderId } }));
  const released = reservations.filter((r) => r.status === "RELEASED");
  for (const { productId } of released) {
    await tx.$queryRaw`SELECT 1 FROM "products" WHERE "id" = ${productId}::uuid FOR UPDATE`;
  }
  const products = await tx.product.findMany({
    where: { id: { in: released.map((r) => r.productId) } },
    select: { id: true, stock: true },
  });
  const stock = new Map(products.map((p) => [p.id, p.stock]));
  if (released.some((r) => (stock.get(r.productId) ?? 0) < r.quantity)) return false;
  for (const reservation of released) {
    if (!(await takeStock(tx, reservation))) throw new AppError("INSUFFICIENT_STOCK");
  }
  await tx.stockReservation.updateMany({ where: { orderId }, data: { status: "COMMITTED" } });
  return true;
}

/** Puts sold units back on sale after a full refund, when the admin asks for it. */
export async function restockOrder(tx: Tx, orderId: string) {
  const reservations = await tx.stockReservation.findMany({
    where: { orderId, status: "COMMITTED" },
  });
  for (const reservation of sorted(reservations)) {
    await tx.stockReservation.update({
      where: { id: reservation.id },
      data: { status: "RELEASED" },
    });
    await tx.product.update({
      where: { id: reservation.productId },
      data: { stock: { increment: reservation.quantity } },
    });
  }
}
