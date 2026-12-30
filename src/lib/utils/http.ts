import "server-only";
import { logger } from "@/lib/security/logger";
import { ValidationError } from "./action";
import { AppError, HTTP_STATUS } from "./errors";

const NO_STORE = { "Cache-Control": "no-store" };

export function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, { status, headers: NO_STORE });
}

/** Turns any error into a short code. Details go to the log, not the client. */
export function errorResponse(name: string, error: unknown) {
  if (error instanceof ValidationError) {
    return jsonResponse({ ok: false, code: error.code, fieldErrors: error.fieldErrors }, 400);
  }
  if (error instanceof AppError) {
    return jsonResponse({ ok: false, code: error.code }, HTTP_STATUS[error.code] ?? 409);
  }
  logger.error("route.failed", { route: name, error });
  return jsonResponse({ ok: false, code: "UNEXPECTED" }, 500);
}
