"use client";

import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { ActionResult } from "@/lib/utils/errors";

/** Copies field errors returned by the server into a React Hook Form. */
export function applyServerErrors<T extends FieldValues>(
  result: Extract<ActionResult<unknown>, { ok: false }>,
  setError: UseFormSetError<T>,
) {
  for (const [name, message] of Object.entries(result.fieldErrors ?? {})) {
    if (name) setError(name as Path<T>, { type: "server", message });
  }
}
