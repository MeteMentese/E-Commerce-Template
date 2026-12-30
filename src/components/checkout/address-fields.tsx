"use client";

import type { UseFormRegister } from "react-hook-form";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { TURKISH_PROVINCES } from "@/config/provinces";
import { useI18n } from "@/i18n/client";

export const ADDRESS_KEYS = ["city", "district", "neighborhood", "line1", "postalCode"] as const;
type AddressKey = (typeof ADDRESS_KEYS)[number];

/** City, district, neighbourhood, street and postal code, in Turkish order. */
export function AddressFields(props: {
  // Used by three different forms, so names are plain strings here.
  register: UseFormRegister<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Path prefix inside the form, e.g. "billing." */
  prefix: string;
  /** Autofill section: "billing" or "shipping". */
  section: string;
  errorOf: (key: AddressKey) => string | undefined;
}) {
  const { m } = useI18n();
  const { register, prefix, section, errorOf } = props;
  const listId = `provinces-${section}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={m.address.city} error={errorOf("city")}>
        {(control) => (
          <Input
            {...control}
            {...register(`${prefix}city`)}
            list={listId}
            autoComplete={`${section} address-level1`}
          />
        )}
      </Field>
      <datalist id={listId}>
        {TURKISH_PROVINCES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <Field label={m.address.district} error={errorOf("district")}>
        {(control) => (
          <Input
            {...control}
            {...register(`${prefix}district`)}
            autoComplete={`${section} address-level2`}
          />
        )}
      </Field>
      <Field label={m.address.neighborhood} error={errorOf("neighborhood")} optional>
        {(control) => (
          <Input
            {...control}
            {...register(`${prefix}neighborhood`)}
            autoComplete={`${section} address-level3`}
          />
        )}
      </Field>
      <Field label={m.address.postalCode} error={errorOf("postalCode")} optional>
        {(control) => (
          <Input
            {...control}
            {...register(`${prefix}postalCode`)}
            inputMode="numeric"
            maxLength={5}
            autoComplete={`${section} postal-code`}
          />
        )}
      </Field>
      <Field label={m.address.line1} error={errorOf("line1")} className="sm:col-span-2">
        {(control) => (
          <Input
            {...control}
            {...register(`${prefix}line1`)}
            autoComplete={`${section} street-address`}
          />
        )}
      </Field>
    </div>
  );
}
