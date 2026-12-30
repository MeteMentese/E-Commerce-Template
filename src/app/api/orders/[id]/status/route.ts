import { requireUser } from "@/features/auth/session";
import { getOrderStatusForUser } from "@/features/orders/queries";
import { refreshStalePayment } from "@/features/payments/reconcile";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { AppError } from "@/lib/utils/errors";
import { errorResponse, jsonResponse } from "@/lib/utils/http";
import { uuidSchema } from "@/schemas/common";

/** Polled by the success page. Another customer's order is simply not found. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await enforceRateLimit("orderStatus", user.id);
    const id = uuidSchema.safeParse((await params).id);
    let order = id.success ? await getOrderStatusForUser(user.id, id.data) : null;
    if (!order) throw new AppError("NOT_FOUND");
    // Covers a callback that failed while the provider was unreachable.
    if (order.status === "PENDING" && (await refreshStalePayment(order.id))) {
      order = (await getOrderStatusForUser(user.id, order.id)) ?? order;
    }
    return jsonResponse({
      ok: true,
      data: { status: order.status, paymentStatus: order.paymentStatus },
    });
  } catch (error) {
    return errorResponse("orderStatus", error);
  }
}
