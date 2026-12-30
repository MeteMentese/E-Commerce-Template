import { z } from "zod";

/** Messages are keys in the `validation` dictionary, not user-facing text. */
export const requiredText = (max: number) =>
  z.string().trim().min(1, "required").max(max, "tooLong");
export const optionalText = (max: number) => z.string().trim().max(max, "tooLong");

export const uuidSchema = z.uuid();
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "tooLong")
  .pipe(z.email("invalidEmail"));

/** Turkish numbers in any common spelling, stored as +90XXXXXXXXXX. */
export function normalizeTurkishPhone(input: string): string | null {
  const digits = input.replace(/[\s()\-.]/g, "");
  const match = /^(?:\+90|0090|90|0)?([2-5]\d{9})$/.exec(digits);
  return match ? `+90${match[1]}` : null;
}

/** "+905320000000" -> "0532 000 00 00". Anything else is returned unchanged. */
export function formatTurkishPhone(phone: string): string {
  const match = /^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return match ? `0${match[1]} ${match[2]} ${match[3]} ${match[4]}` : phone;
}

export const phoneSchema = z.string().transform((value, context) => {
  const phone = normalizeTurkishPhone(value);
  if (!phone) {
    context.addIssue({ code: "custom", message: value.trim() ? "invalidPhone" : "required" });
    return z.NEVER;
  }
  return phone;
});

/** Checksum validation of a T.C. kimlik numarası. It does not prove identity. */
export function isValidTurkishId(value: string): boolean {
  if (!/^[1-9]\d{10}$/.test(value)) return false;
  const d = [...value].map(Number) as number[];
  const at = (i: number) => d[i] ?? 0;
  const odd = at(0) + at(2) + at(4) + at(6) + at(8);
  const even = at(1) + at(3) + at(5) + at(7);
  const tenth = (((odd * 7 - even) % 10) + 10) % 10;
  const eleventh = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return tenth === at(9) && eleventh === at(10);
}

export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    result[key] ??= issue.message;
  }
  return result;
}
