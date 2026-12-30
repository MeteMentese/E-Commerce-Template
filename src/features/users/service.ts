import "server-only";
import type { z } from "zod";
import type { UserModel } from "@/generated/prisma/models";
import { recordAudit } from "@/features/admin/audit";
import { getAuthGateway } from "@/features/auth/gateway";
import { getDb, inTransaction } from "@/lib/database/client";
import { AppError } from "@/lib/utils/errors";
import type { savedAddressSchema } from "@/schemas/address";

type SavedAddress = z.output<typeof savedAddressSchema>;

export function listAddresses(userId: string) {
  return getDb().address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

/** Every query filters by userId, so another customer's address id finds nothing. */
export async function saveAddress(userId: string, id: string | null, data: SavedAddress) {
  await inTransaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    const count = await tx.address.count({ where: { userId } });
    if (id === null && count >= 20) throw new AppError("INVALID_INPUT");
    const isDefault = data.isDefault || count === 0;
    if (isDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true, ...(id ? { id: { not: id } } : {}) },
        data: { isDefault: false },
      });
    }
    if (id === null) {
      await tx.address.create({ data: { ...data, isDefault, userId } });
      return;
    }
    const updated = await tx.address.updateMany({
      where: { id, userId },
      data: { ...data, isDefault },
    });
    if (updated.count === 0) throw new AppError("NOT_FOUND");
  });
}

export async function deleteAddress(userId: string, id: string) {
  const deleted = await getDb().address.deleteMany({ where: { id, userId } });
  if (deleted.count === 0) throw new AppError("NOT_FOUND");
}

/**
 * Closes an account. The profile is anonymised and addresses and the cart are
 * removed. Orders, payments and their address snapshots stay, because financial
 * records usually must be kept; confirm the period with your adviser.
 */
export async function deleteAccount(user: UserModel) {
  // Admins must first be demoted by another admin, so access is never lost by accident.
  if (user.role === "ADMIN") throw new AppError("FORBIDDEN");
  await inTransaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${user.id}::uuid FOR UPDATE`;
    const open = await tx.order.count({
      where: {
        userId: user.id,
        OR: [
          { status: { in: ["PENDING", "CONFIRMED", "PROCESSING"] } },
          { needsReview: true },
          { refunds: { some: { status: { in: ["PENDING", "UNKNOWN"] } } } },
        ],
      },
    });
    if (open > 0) throw new AppError("OPEN_ORDERS");
    await tx.address.deleteMany({ where: { userId: user.id } });
    await tx.cart.deleteMany({ where: { userId: user.id } });
    await tx.entitlement.updateMany({
      where: { userId: user.id, status: "ACTIVE" },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    await tx.emailMessage.deleteMany({ where: { dedupeKey: `welcome:${user.id}` } });
    await tx.user.update({
      where: { id: user.id },
      data: {
        email: `deleted-${user.id}@deleted.invalid`,
        fullName: "",
        phone: null,
        deletedAt: new Date(),
      },
    });
    await recordAudit(
      { actorId: user.id, action: "account.deleted", entityType: "user", entityId: user.id },
      tx,
    );
    // Last, so a failure here rolls everything back.
    await getAuthGateway().deleteIdentity(user.authId);
  });
}
