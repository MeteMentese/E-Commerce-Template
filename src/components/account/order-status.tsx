import { Badge, type Tone } from "@/components/ui/badge";
import type {
  FulfillmentStatus,
  OrderStatus,
  PaymentStatus,
  RefundStatus,
} from "@/generated/prisma/enums";
import { getMessages } from "@/i18n/server";

const ORDER_TONES: Record<OrderStatus, Tone> = {
  PENDING: "warning",
  CONFIRMED: "success",
  PROCESSING: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
};
const PAYMENT_TONES: Record<PaymentStatus, Tone> = {
  PENDING: "warning",
  PROCESSING: "warning",
  SUCCEEDED: "success",
  FAILED: "danger",
  CANCELLED: "neutral",
  PARTIALLY_REFUNDED: "neutral",
  REFUNDED: "neutral",
};
const REFUND_TONES: Record<RefundStatus, Tone> = {
  PENDING: "warning",
  SUCCEEDED: "success",
  FAILED: "danger",
  UNKNOWN: "warning",
};

export async function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={ORDER_TONES[status]}>{(await getMessages()).order.status[status]}</Badge>;
}
export async function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <Badge tone={PAYMENT_TONES[status]}>{(await getMessages()).order.paymentStatus[status]}</Badge>
  );
}
export async function FulfillmentStatusBadge({ status }: { status: FulfillmentStatus }) {
  return <Badge>{(await getMessages()).order.fulfillmentStatus[status]}</Badge>;
}
export async function RefundStatusBadge({ status }: { status: RefundStatus }) {
  return (
    <Badge tone={REFUND_TONES[status]}>{(await getMessages()).order.refundStatus[status]}</Badge>
  );
}
