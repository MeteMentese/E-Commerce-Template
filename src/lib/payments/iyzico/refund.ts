import { minorToDecimal } from "@/lib/utils/money";
import { PaymentProviderError, type RefundInput, type RefundResult } from "../types";
import { iyzicoRequest, safeCode, type IyzicoConfig } from "./client";
import { isValidRefundSignature } from "./verification";

/**
 * Refund V2 works on the payment id and accepts partial amounts, so no
 * per-item breakdown is needed.
 * https://docs.iyzico.com/en/advanced/refund-and-cancel
 */
const REFUND_PATH = "/v2/payment/refund";

export async function refundCheckoutPayment(
  config: IyzicoConfig,
  input: RefundInput,
): Promise<RefundResult> {
  const response = await iyzicoRequest(config, REFUND_PATH, {
    locale: "tr",
    conversationId: input.refundId,
    paymentId: input.providerPaymentId,
    price: minorToDecimal(input.amountMinor),
    currency: input.currency,
    ip: input.ip,
  });
  if (response.status !== "success") {
    return { outcome: "FAILED", failureCode: safeCode(response.errorCode, "REFUND_FAILED") };
  }
  // The provider says the money moved but the answer cannot be authenticated:
  // a person has to check it, so report "uncertain" rather than guess.
  if (
    !isValidRefundSignature(response, config.secretKey) ||
    response.conversationId !== input.refundId
  ) {
    throw new PaymentProviderError("RESPONSE_SIGNATURE_INVALID", true);
  }
  const reference = response.refundHostReference ?? response.hostReference;
  return {
    outcome: "SUCCEEDED",
    providerRefundId: typeof reference === "string" ? reference : null,
  };
}
