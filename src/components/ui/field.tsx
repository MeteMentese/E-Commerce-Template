"use client";

import { useId, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils/cn";

export type FieldControlProps = {
  id: string;
  "aria-invalid": boolean | undefined;
  "aria-describedby": string | undefined;
};

/** Connects label, control, hint and error message for assistive technology. */
export function Field(props: {
  label: ReactNode;
  /** A key of the `validation` dictionary. */
  error?: string | undefined;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}) {
  const id = useId();
  const { m, fieldError } = useI18n();
  const error = fieldError(props.error);
  const describedBy =
    [error && `${id}-error`, props.hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("grid content-start gap-1.5", props.className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {props.label}
        {props.optional && (
          <span className="font-normal text-muted-foreground"> ({m.common.optional})</span>
        )}
      </label>
      {props.children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
      {props.hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {props.hint}
        </p>
      )}
    </div>
  );
}

export function CheckboxField(props: {
  label: ReactNode;
  error?: string | undefined;
  children: (control: FieldControlProps) => ReactNode;
}) {
  const id = useId();
  const error = useI18n().fieldError(props.error);
  return (
    <div className="grid gap-1">
      <div className="flex items-start gap-3">
        {props.children({
          id,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? `${id}-error` : undefined,
        })}
        <label htmlFor={id} className="leading-snug">
          {props.label}
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} className="pl-8 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
