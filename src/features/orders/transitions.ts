import type { FulfillmentStatus, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

export type FulfillmentTarget = "PROCESSING" | "SHIPPED" | "DELIVERED";

/** The only fulfilment steps an administrator may take from the current state. */
export function nextFulfillmentStatuses(order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  confirmedAt: Date | null;
}): FulfillmentTarget[] {
  const paid = order.paymentStatus === "SUCCEEDED" || order.paymentStatus === "PARTIALLY_REFUNDED";
  if (!paid || !order.confirmedAt || order.status === "CANCELLED") return [];
  switch (order.fulfillmentStatus) {
    case "UNFULFILLED":
      return ["PROCESSING", "SHIPPED"];
    case "PROCESSING":
      return ["SHIPPED"];
    case "SHIPPED":
      return ["DELIVERED"];
    default:
      return [];
  }
}
