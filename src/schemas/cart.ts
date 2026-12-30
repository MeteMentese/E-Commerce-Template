import { z } from "zod";
import { commerceConfig } from "@/config/commerce";

export const cartItemSchema = z.object({
  productId: z.uuid(),
  quantity: z.number().int().min(0).max(1_000),
});
export const cartItemsSchema = z.array(cartItemSchema).max(commerceConfig.limits.maxDistinctItems);
export const couponCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/);
