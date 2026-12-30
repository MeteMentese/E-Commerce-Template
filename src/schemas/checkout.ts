import { z } from "zod";
import { addressFieldsSchema } from "./address";
import { couponCodeSchema } from "./cart";
import { isValidTurkishId, optionalText, phoneSchema, requiredText } from "./common";

const identityNumber = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidTurkishId(value), "invalidIdentityNumber");

/** Shared by the form and the server. Prices are deliberately absent. */
export const checkoutFormSchema = z.object({
  fullName: requiredText(120).refine((name) => /\S+\s+\S+/.test(name), "fullNameRequired"),
  phone: phoneSchema,
  identityNumber,
  billing: addressFieldsSchema.omit({ fullName: true, phone: true }).extend({
    companyName: optionalText(160),
    taxOffice: optionalText(80),
    taxNumber: z
      .string()
      .trim()
      .regex(/^(\d{10,11})?$/, "invalidTaxNumber"),
  }),
  shippingSameAsBilling: z.boolean(),
  /** null when it equals the billing address or nothing is shipped. */
  shipping: addressFieldsSchema.nullable(),
  note: optionalText(500),
  agreements: z.object({
    distanceSales: z.literal(true, "agreementRequired"),
    preInformation: z.literal(true, "agreementRequired"),
  }),
});

export const checkoutRequestSchema = checkoutFormSchema.extend({
  idempotencyKey: z.uuid(),
  /** The total the customer saw. A mismatch stops checkout; it never sets a price. */
  expectedTotalMinor: z.number().int().nonnegative(),
  buyNow: z
    .object({ productId: z.uuid(), quantity: z.number().int().min(1).max(1_000) })
    .nullable(),
  couponCode: couponCodeSchema.nullable(),
});

export type CheckoutFormInput = z.input<typeof checkoutFormSchema>;
export type CheckoutRequest = z.output<typeof checkoutRequestSchema>;
export type CheckoutRequestInput = z.input<typeof checkoutRequestSchema>;
