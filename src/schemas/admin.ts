import { z } from "zod";
import { isSafeObjectKey } from "@/lib/storage/validation";
import { parseMoneyInput } from "@/lib/utils/money";
import { optionalText, requiredText } from "./common";

const MAX_PRICE_MINOR = 1_000_000_000;

const money = z.string().transform((value, context) => {
  const minor = parseMoneyInput(value);
  if (minor === null || minor > MAX_PRICE_MINOR) {
    context.addIssue({ code: "custom", message: value.trim() ? "invalidAmount" : "required" });
    return z.NEVER;
  }
  return minor;
});
const optionalMoney = z.union([z.literal("").transform(() => null), money]);

const integer = (max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, "invalidNumber")
    .transform(Number)
    .refine((value) => value <= max, "invalidNumber");
const optionalInteger = (max: number) =>
  z.union([z.literal("").transform(() => null), integer(max)]);

const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "invalidSlug")
  .max(80, "tooLong");

/** Images come from our own upload endpoint or from /public. */
export const imageUrlSchema = z
  .string()
  .max(500)
  .refine(
    (url) => /^\/(?!\/)[\w./-]+$/.test(url) || /^https:\/\/[\w.-]+\.supabase\.co\//.test(url),
  );

export const productFormSchema = z
  .object({
    name: requiredText(160),
    slug,
    sku: requiredText(60),
    summary: optionalText(200),
    description: optionalText(5_000),
    type: z.enum(["PHYSICAL", "DIGITAL"]),
    status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]),
    categoryId: z.union([z.literal("").transform(() => null), z.uuid()]),
    price: money,
    compareAt: optionalMoney,
    trackInventory: z.boolean(),
    /** Stock when the form was opened, so sales made meanwhile are not undone. */
    loadedStock: z.number().int().min(0),
    stock: integer(1_000_000),
    isFeatured: z.boolean(),
    digitalFileKey: z
      .string()
      .trim()
      .refine((key) => key === "" || isSafeObjectKey(key), "invalidFileKey"),
    digitalFileName: optionalText(120),
    images: z.array(z.object({ url: imageUrlSchema, alt: optionalText(200) })).max(8),
  })
  .refine((p) => p.compareAt === null || p.compareAt > p.price, {
    path: ["compareAt"],
    message: "compareAtTooLow",
  })
  .refine((p) => p.type !== "DIGITAL" || p.status !== "ACTIVE" || p.digitalFileKey !== "", {
    path: ["digitalFileKey"],
    message: "digitalFileRequired",
  });

export const categoryFormSchema = z.object({
  name: requiredText(80),
  slug,
  description: optionalText(300),
  position: integer(10_000),
  isActive: z.boolean(),
});

const optionalDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "invalidDate")
  .transform((value) => value || null);

export const couponFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,40}$/, "invalidCouponCode")
      .transform((code) => code.toLocaleUpperCase("en-US")),
    type: z.enum(["PERCENTAGE", "FIXED_AMOUNT"]),
    value: requiredText(20),
    minOrder: optionalMoney,
    usageLimit: optionalInteger(1_000_000),
    perUserLimit: optionalInteger(1_000),
    startsAt: optionalDate,
    expiresAt: optionalDate,
    isActive: z.boolean(),
  })
  .transform((data, context) => {
    // "12,5" percent becomes 1250 basis points; "50" lira becomes 5000 kuruş.
    const value = parseMoneyInput(data.value.replace("%", ""));
    const max = data.type === "PERCENTAGE" ? 10_000 : MAX_PRICE_MINOR;
    if (value === null || value <= 0 || value > max) {
      context.addIssue({ code: "custom", path: ["value"], message: "invalidAmount" });
      return z.NEVER;
    }
    if (data.startsAt && data.expiresAt && data.expiresAt < data.startsAt) {
      context.addIssue({ code: "custom", path: ["expiresAt"], message: "invalidDate" });
      return z.NEVER;
    }
    return { ...data, value };
  });

export const refundFormSchema = z.object({
  paymentId: z.uuid(),
  amount: money,
  reason: optionalText(200),
  restock: z.boolean(),
  idempotencyKey: z.uuid(),
});

export const fulfillmentFormSchema = z.object({
  orderId: z.uuid(),
  target: z.enum(["PROCESSING", "SHIPPED", "DELIVERED"]),
  carrier: optionalText(80),
  trackingNumber: optionalText(80),
});

export type ProductFormInput = z.input<typeof productFormSchema>;
export type ProductFormData = z.output<typeof productFormSchema>;
export type CategoryFormInput = z.input<typeof categoryFormSchema>;
export type CouponFormInput = z.input<typeof couponFormSchema>;
export type CouponFormData = z.output<typeof couponFormSchema>;
