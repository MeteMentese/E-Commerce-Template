import { commerceConfig } from "@/config/commerce";
import { decimalToMinor, minorToDecimal } from "@/lib/utils/money";
import {
  PaymentProviderError,
  type InitializedPayment,
  type InitializePaymentInput,
  type PaymentAddress,
  type PaymentResult,
} from "../types";
import { iyzicoRequest, safeCode, type IyzicoConfig, type IyzicoResponse } from "./client";
import { isValidInitializeSignature, isValidRetrieveSignature } from "./verification";

const INITIALIZE_PATH = "/payment/iyzipos/checkoutform/initialize/auth/ecom";
const RETRIEVE_PATH = "/payment/iyzipos/checkoutform/auth/ecom/detail";

function toAddress(address: PaymentAddress) {
  return {
    contactName: address.contactName,
    city: address.city,
    country: address.countryName,
    address: address.addressLine,
    ...(address.postalCode ? { zipCode: address.postalCode } : {}),
  };
}

export function buildInitializePayload(input: InitializePaymentInput, identityNumber?: string) {
  const amount = minorToDecimal(input.amountMinor);
  // Zero-value lines (fully discounted items) are left out. Their amount is 0,
  // so the remaining lines still add up to `price`.
  const items = input.items.filter((item) => item.amountMinor > 0);
  return {
    locale: input.locale,
    conversationId: input.conversationId,
    price: amount,
    paidPrice: amount,
    currency: input.currency,
    basketId: input.basketId,
    paymentGroup: "PRODUCT",
    callbackUrl: input.callbackUrl,
    enabledInstallments: commerceConfig.payments.enabledInstallments,
    buyer: {
      id: input.customerId,
      name: input.buyer.firstName,
      surname: input.buyer.lastName,
      ...(identityNumber ? { identityNumber } : {}),
      email: input.buyer.email,
      gsmNumber: input.buyer.phone,
      registrationAddress: input.billingAddress.addressLine,
      city: input.billingAddress.city,
      country: input.billingAddress.countryName,
      ...(input.billingAddress.postalCode ? { zipCode: input.billingAddress.postalCode } : {}),
      ip: input.customerIp,
    },
    billingAddress: toAddress(input.billingAddress),
    ...(input.shippingAddress ? { shippingAddress: toAddress(input.shippingAddress) } : {}),
    basketItems: items.map((item) => ({
      id: item.id,
      name: item.name.slice(0, 200),
      category1: item.category || "Genel",
      itemType: item.type === "PHYSICAL" ? "PHYSICAL" : "VIRTUAL",
      price: minorToDecimal(item.amountMinor),
    })),
  };
}

export async function initializeCheckoutForm(
  config: IyzicoConfig,
  input: InitializePaymentInput,
  defaultIdentityNumber?: string,
): Promise<InitializedPayment> {
  const response = await iyzicoRequest(
    config,
    INITIALIZE_PATH,
    buildInitializePayload(input, input.identityNumber ?? defaultIdentityNumber),
  );
  if (response.status !== "success") {
    throw new PaymentProviderError(safeCode(response.errorCode, "INITIALIZE_FAILED"));
  }
  if (
    !isValidInitializeSignature(response, config.secretKey) ||
    response.conversationId !== input.conversationId
  ) {
    throw new PaymentProviderError("RESPONSE_SIGNATURE_INVALID");
  }

  const { token, paymentPageUrl } = response;
  if (typeof token !== "string" || typeof paymentPageUrl !== "string") {
    throw new PaymentProviderError("INVALID_RESPONSE");
  }
  const url = new URL(paymentPageUrl);
  if (url.protocol !== "https:" || !/(^|\.)(iyzipay|iyzico)\.com$/.test(url.hostname)) {
    throw new PaymentProviderError("UNEXPECTED_PAYMENT_URL");
  }
  return { token, paymentPageUrl: url.toString() };
}

function toRisk(value: unknown): PaymentResult["risk"] {
  switch (Number(value)) {
    case 1:
      return "APPROVED";
    case 0:
      return value === null || value === undefined || value === "" ? null : "REVIEW";
    case -1:
      return "REJECTED";
    default:
      return null;
  }
}

function text(value: unknown): string | null {
  if (typeof value === "number") return String(value);
  return typeof value === "string" && value !== "" ? value : null;
}

function amount(value: unknown): number | null {
  return typeof value === "string" || typeof value === "number" ? decimalToMinor(value) : null;
}

export function toPaymentResult(response: IyzicoResponse, token: string): PaymentResult {
  const outcome =
    response.paymentStatus === "SUCCESS"
      ? "SUCCEEDED"
      : response.paymentStatus === "FAILURE"
        ? "FAILED"
        : "PENDING";
  const items = Array.isArray(response.itemTransactions) ? response.itemTransactions : [];
  return {
    outcome,
    risk: toRisk(response.fraudStatus),
    token,
    conversationId: text(response.conversationId),
    basketId: text(response.basketId),
    providerPaymentId: text(response.paymentId),
    paidMinor: amount(response.paidPrice),
    currency: text(response.currency),
    failureCode: outcome === "FAILED" ? safeCode(response.errorCode, "PAYMENT_FAILED") : null,
    items: items.flatMap((item: Record<string, unknown>) => {
      const itemId = text(item.itemId);
      const transactionId = text(item.paymentTransactionId);
      const paidMinor = amount(item.paidPrice);
      return itemId && transactionId && paidMinor !== null
        ? [{ itemId, transactionId, paidMinor }]
        : [];
    }),
  };
}

export async function retrieveCheckoutForm(
  config: IyzicoConfig,
  input: { token: string; conversationId: string },
): Promise<PaymentResult> {
  const response = await iyzicoRequest(config, RETRIEVE_PATH, {
    locale: "tr",
    conversationId: input.conversationId,
    token: input.token,
  });

  // `status` describes the API call and `paymentStatus` describes the payment.
  // Without a payment status there is nothing to act on, so ask again later.
  if (response.paymentStatus === undefined || response.paymentStatus === null) {
    if (response.status === "success") {
      return { ...toPaymentResult(response, input.token), outcome: "PENDING" };
    }
    throw new PaymentProviderError(safeCode(response.errorCode, "RETRIEVE_FAILED"));
  }

  if (response.paymentStatus === "SUCCESS") {
    // A success is trusted only with a valid signature for this exact token.
    if (response.status !== "success" || response.token !== input.token) {
      throw new PaymentProviderError("INCONSISTENT_RESPONSE");
    }
    if (!isValidRetrieveSignature(response, config.secretKey)) {
      throw new PaymentProviderError("RESPONSE_SIGNATURE_INVALID");
    }
  }
  return toPaymentResult(response, input.token);
}
