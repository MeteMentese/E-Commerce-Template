import "server-only";
import type { UserModel } from "@/generated/prisma/models";
import { recordAudit } from "@/features/admin/audit";
import { lockOrder } from "@/features/payments/settlement";
import { inTransaction } from "@/lib/database/client";
import { enqueueEmail } from "@/lib/email/outbox";
import { AppError } from "@/lib/utils/errors";
import { nextFulfillmentStatuses, type FulfillmentTarget } from "./transitions";

export async function updateFulfillment(
  admin: UserModel,
  orderId: string,
  target: FulfillmentTarget,
  shipment: { carrier: string; trackingNumber: string },
) {
  if (admin.role !== "ADMIN") throw new AppError("FORBIDDEN");
  await inTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!nextFulfillmentStatuses(order).includes(target)) throw new AppError("INVALID_TRANSITION");
    const now = new Date();
    await tx.order.update({
      where: { id: orderId },
      data: {
        fulfillmentStatus: target,
        ...(target === "PROCESSING" ? { status: "PROCESSING" } : {}),
        ...(target === "SHIPPED"
          ? {
              status: "PROCESSING",
              shippedAt: now,
              carrier: shipment.carrier || null,
              trackingNumber: shipment.trackingNumber || null,
            }
          : {}),
        ...(target === "DELIVERED" ? { status: "COMPLETED", deliveredAt: now } : {}),
      },
    });
    if (target === "SHIPPED") {
      await enqueueEmail(tx, {
        template: "shippingConfirmation",
        data: { orderId },
        dedupeKey: `shipping-confirmation:${orderId}`,
        recipient: order.customerEmail,
        locale: order.locale,
      });
    }
    await recordAudit(
      {
        actorId: admin.id,
        action: "order.fulfillment_updated",
        entityType: "order",
        entityId: orderId,
        metadata: { from: order.fulfillmentStatus, to: target },
      },
      tx,
    );
  });
}
