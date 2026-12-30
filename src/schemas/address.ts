import { z } from "zod";
import { optionalText, phoneSchema, requiredText } from "./common";

export const addressFieldsSchema = z.object({
  fullName: requiredText(120),
  phone: phoneSchema,
  city: requiredText(60),
  district: requiredText(60),
  neighborhood: optionalText(80),
  line1: requiredText(250),
  postalCode: z
    .string()
    .trim()
    .regex(/^(\d{5})?$/, "invalidPostalCode"),
});

export const savedAddressSchema = addressFieldsSchema.extend({
  title: requiredText(40),
  isDefault: z.boolean(),
});

export type AddressFields = z.output<typeof addressFieldsSchema>;
export type AddressFieldsInput = z.input<typeof addressFieldsSchema>;
export type SavedAddressInput = z.input<typeof savedAddressSchema>;

/** "Caferağa Mah., Moda Cad. No: 1, 34710 Kadıköy / İstanbul" */
export function formatAddressLines(address: {
  neighborhood?: string;
  line1: string;
  postalCode?: string;
  district: string;
  city: string;
}): string[] {
  return [
    [address.neighborhood, address.line1].filter(Boolean).join(", "),
    `${address.postalCode ? `${address.postalCode} ` : ""}${address.district} / ${address.city}`,
  ];
}
