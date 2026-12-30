import "server-only";
import type { Tx } from "@/lib/database/client";
import type { getDb } from "@/lib/database/client";

export type EmailTemplate =
  | { template: "welcome"; data: { name: string } }
  | { template: "orderConfirmation"; data: { orderId: string } }
  | { template: "paymentConfirmation"; data: { orderId: string; paymentId: string } }
  | { template: "shippingConfirmation"; data: { orderId: string } }
  | { template: "refundConfirmation"; data: { orderId: string; refundId: string } };

/**
 * Queues an email inside the same transaction as the change it reports. The
 * unique dedupeKey means duplicate payment notifications queue nothing new.
 */
export async function enqueueEmail(
  client: Tx | ReturnType<typeof getDb>,
  message: EmailTemplate & { dedupeKey: string; recipient: string; locale: string },
) {
  await client.emailMessage.createMany({
    data: [
      {
        dedupeKey: message.dedupeKey,
        template: message.template,
        data: message.data,
        recipient: message.recipient,
        locale: message.locale,
      },
    ],
    skipDuplicates: true,
  });
}
