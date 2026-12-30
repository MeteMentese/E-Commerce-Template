import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { fieldErrorsOf } from "@/schemas/common";
import { logger } from "@/lib/security/logger";
import { AppError, type ActionResult } from "./errors";

/** Runs a Server Action body and turns every failure into a safe result. */
export async function runAction<T>(name: string, work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ValidationError) {
      return { ok: false, code: "INVALID_INPUT", fieldErrors: error.fieldErrors };
    }
    if (error instanceof AppError) return { ok: false, code: error.code };
    logger.error("action.failed", { action: name, error });
    return { ok: false, code: "UNEXPECTED" };
  }
}

export class ValidationError extends AppError {
  constructor(readonly fieldErrors: Record<string, string>) {
    super("INVALID_INPUT");
  }
}

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError(fieldErrorsOf(result.error));
  return result.data;
}
