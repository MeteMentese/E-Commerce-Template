import { z } from "zod";
import { phoneSchema, requiredText } from "./common";

export const profileSchema = z.object({
  fullName: requiredText(120),
  phone: z.union([z.literal("").transform(() => null), phoneSchema]),
});
export const deleteAccountSchema = z.object({
  confirmation: z.string().max(254),
  password: z.string().max(200),
});
