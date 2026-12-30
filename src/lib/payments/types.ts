import type { ProductType } from "@/generated/prisma/enums";

export type PaymentProviderName = "iyzico" | "mock";

export type PaymentParty = {
  firstName: string;
  lastName: string;
  email: string;
  /** E.164, e.g. +905320000000 */
  phone: string;
};

export type PaymentAddress = {
  contactName: string;
  addressLine: string;
  city: string;
  countryName: string;
  postalCode: string;
};

export type InitializePaymentInput = {
  /** Our Payment.id. The provider echoes it back with the result. */
  conversationId: string;
  /** Our Order.id. */
  basketId: string;
  amountMinor: number;
  currency: string;
  locale: "tr" | "en";
  callbackUrl: string;
  customerId: string;
  customerIp: string;
  buyer: PaymentParty;
  /** Passed straight to the provider. Never stored or logged. */
  identityNumber?: string;
  billingAddress: PaymentAddress;
  /** Omitted for digital-only orders. */
  shippingAddress?: PaymentAddress;
  /** Amounts add up to amountMinor exactly. */
  items: {
    id: string;
    name: string;
    category: string;
    type: ProductType;
    amountMinor: number;
  }[];
};

export type InitializedPayment = { token: string; paymentPageUrl: string };

/**
 * A result read directly from the provider. `outcome` is the only field the
 * application acts on; PENDING means "ask again later".
 */
export type PaymentResult = {
  outcome: "SUCCEEDED" | "FAILED" | "PENDING";
  risk: "APPROVED" | "REVIEW" | "REJECTED" | null;
  token: string;
  conversationId: string | null;
  basketId: string | null;
  providerPaymentId: string | null;
  paidMinor: number | null;
  currency: string | null;
  failureCode: string | null;
  items: { itemId: string; transactionId: string; paidMinor: number }[];
};

export type PaymentNotification = {
  /** Unique per notification, used to drop duplicates. */
  eventKey: string;
  eventType: string;
  token: string | null;
  conversationId: string | null;
  /** The provider says the payment has finished, so a result must be readable. */
  final: boolean;
  /** Whitelisted, non-sensitive fields kept for troubleshooting. */
  payload: Record<string, string | number | null>;
};

export type RefundInput = {
  refundId: string;
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
  ip: string;
};

export type RefundResult =
  | { outcome: "SUCCEEDED"; providerRefundId: string | null }
  | { outcome: "FAILED"; failureCode: string };

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  /** Whether checkout must collect a Turkish identity number for this provider. */
  readonly requiresIdentityNumber: boolean;

  /** Starts a hosted payment session and returns where to send the customer. */
  initializePayment(input: InitializePaymentInput): Promise<InitializedPayment>;

  /** Reads the authoritative result from the provider. */
  retrievePayment(input: { token: string; conversationId: string }): Promise<PaymentResult>;

  /** Authenticates a server-to-server notification. Throws when invalid. */
  verifyNotification(input: { rawBody: string; headers: Headers }): PaymentNotification;

  /**
   * Refunds part or all of a payment. Must throw PaymentProviderError with
   * `uncertain: true` when it is unknown whether the refund happened.
   */
  refundPayment(input: RefundInput): Promise<RefundResult>;
}

export class PaymentProviderError extends Error {
  constructor(
    /** Safe to log and store. Never shown to customers. */
    readonly code: string,
    /** The request may have reached the provider and taken effect. */
    readonly uncertain = false,
  ) {
    super(`Payment provider error: ${code}`);
    this.name = "PaymentProviderError";
  }
}

export class InvalidNotificationError extends Error {
  constructor(readonly reason: "SIGNATURE_MISSING" | "SIGNATURE_INVALID" | "MALFORMED") {
    super(`Invalid payment notification: ${reason}`);
    this.name = "InvalidNotificationError";
  }
}
