/** Codes are translated in src/i18n/messages. Never put internals in them. */
export const ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "INVALID_INPUT",
  "RATE_LIMITED",
  "FEATURE_DISABLED",
  "UNEXPECTED",
  "INVALID_CREDENTIALS",
  "EMAIL_NOT_CONFIRMED",
  "EMAIL_TAKEN",
  "WEAK_PASSWORD",
  "NOT_AVAILABLE_IN_MOCK_MODE",
  "CART_EMPTY",
  "CART_CHANGED",
  "CART_LIMIT",
  "PRODUCT_UNAVAILABLE",
  "INSUFFICIENT_STOCK",
  "TOTAL_TOO_LOW",
  "TOTAL_TOO_HIGH",
  "SHIPPING_ADDRESS_REQUIRED",
  "IDENTITY_NUMBER_REQUIRED",
  "AGREEMENTS_REQUIRED",
  "PAYMENT_INIT_FAILED",
  "COUPON_NOT_FOUND",
  "COUPON_INACTIVE",
  "COUPON_EXPIRED",
  "COUPON_NOT_STARTED",
  "COUPON_MIN_ORDER",
  "COUPON_LIMIT_REACHED",
  "COUPON_ALREADY_USED",
  "REFUND_NOT_ALLOWED",
  "REFUND_AMOUNT_INVALID",
  "REFUND_FAILED",
  "REFUND_UNCERTAIN",
  "INVALID_TRANSITION",
  "OPEN_ORDERS",
  "SLUG_TAKEN",
  "CODE_TAKEN",
  "FILE_INVALID",
  "FILE_TOO_LARGE",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "AppError";
  }
}

export type FieldErrors = Record<string, string>;

export type ActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; code: ErrorCode; fieldErrors?: FieldErrors };

export const HTTP_STATUS: Partial<Record<ErrorCode, number>> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  UNEXPECTED: 500,
  PAYMENT_INIT_FAILED: 502,
};
