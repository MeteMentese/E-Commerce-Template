import { z } from "zod";
import { emailSchema, requiredText } from "./common";

/** Supabase enforces its own minimum too; keep the dashboard setting in line. */
export const passwordSchema = z.string().min(10, "passwordTooShort").max(72, "tooLong");

export const loginSchema = z.object({ email: emailSchema, password: z.string().max(200) });
export const registerSchema = z.object({
  fullName: requiredText(120),
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, "agreementRequired"),
});
/** Mock mode has no passwords at all. */
export const mockRegisterSchema = registerSchema.extend({ password: z.string() });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const newPasswordSchema = z
  .object({ password: passwordSchema, confirmation: z.string() })
  .refine((v) => v.password === v.confirmation, {
    path: ["confirmation"],
    message: "passwordMismatch",
  });
