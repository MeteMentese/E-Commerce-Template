"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CreditCard, FlaskConical } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { CouponForm } from "@/components/cart/coupon-form";
import { TotalsList } from "@/components/cart/totals";
import { ProductImage } from "@/components/products/product-image";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { quoteBuyNowAction, setCouponAction } from "@/features/cart/actions";
import type { CartView } from "@/features/cart/types";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n/client";
import type { ActionResult, ErrorCode } from "@/lib/utils/errors";
import { fill } from "@/lib/utils/text";
import type { AddressFieldsInput } from "@/schemas/address";
import {
  checkoutFormSchema,
  type CheckoutFormInput,
  type CheckoutRequestInput,
} from "@/schemas/checkout";
import { ADDRESS_KEYS, AddressFields } from "./address-fields";

export type SavedAddress = AddressFieldsInput & { id: string; title: string; isDefault: boolean };
type FormValues = Omit<CheckoutFormInput, "shipping"> & { shipping: AddressFieldsInput };

const EMPTY_ADDRESS: AddressFieldsInput = {
  fullName: "",
  phone: "",
  city: "",
  district: "",
  neighborhood: "",
  line1: "",
  postalCode: "",
};
const base = zodResolver(checkoutFormSchema) as unknown as Resolver<FormValues>;

export function CheckoutForm(props: {
  initialQuote: CartView;
  buyNow: { productId: string; quantity: number } | null;
  customer: { fullName: string; email: string; phone: string };
  addresses: SavedAddress[];
  needsIdentityNumber: boolean;
  couponsEnabled: boolean;
  mockPayments: boolean;
}) {
  const { m, money, errorText } = useI18n();
  const router = useRouter();
  const [quote, setQuote] = useState(props.initialQuote);
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [corporate, setCorporate] = useState(false);
  // One key per attempt: a double click or a retry after a dropped connection
  // reaches the same order. A new attempt after a definite failure gets a new key.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const preset = props.addresses.find((address) => address.isDefault) ?? props.addresses[0];
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    // Hidden shipping fields must not block the form.
    resolver: (values, context, options) =>
      base(
        {
          ...values,
          shipping: (needsShipping(values) ? values.shipping : null) as AddressFieldsInput,
        },
        context,
        options,
      ),
    defaultValues: {
      fullName: props.customer.fullName,
      phone: props.customer.phone || preset?.phone || "",
      identityNumber: "",
      billing: {
        ...pick(preset ?? EMPTY_ADDRESS),
        companyName: "",
        taxOffice: "",
        taxNumber: "",
      },
      shippingSameAsBilling: true,
      shipping: EMPTY_ADDRESS,
      note: "",
      agreements: { distanceSales: false as never, preInformation: false as never },
    },
  });
  const sameAddress = useWatch({ control, name: "shippingSameAsBilling" });

  function needsShipping(values: FormValues) {
    return quote.requiresShipping && !values.shippingSameAsBilling;
  }

  const submit = handleSubmit(
    async (values) => {
      setFailure(null);
      setInvalid(false);
      if (props.needsIdentityNumber && !values.identityNumber) {
        setError("identityNumber", { message: "required" }, { shouldFocus: true });
        return;
      }
      const request: CheckoutRequestInput = {
        ...values,
        billing: corporate
          ? values.billing
          : { ...values.billing, companyName: "", taxOffice: "", taxNumber: "" },
        shipping: needsShipping(values) ? values.shipping : null,
        idempotencyKey,
        expectedTotalMinor: quote.totalMinor,
        buyNow: props.buyNow,
        couponCode: quote.coupon && !quote.coupon.error ? quote.coupon.code : null,
      };
      let result: ActionResult<{ redirectUrl: string }>;
      try {
        const response = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        });
        result = (await response.json()) as typeof result;
      } catch {
        // Unknown outcome: keep the key, so trying again resumes the same order.
        setFailure("UNEXPECTED");
        return;
      }
      if (result.ok) {
        setRedirecting(true);
        window.location.assign(result.data.redirectUrl);
        return;
      }
      if (result.code === "UNAUTHENTICATED") {
        window.location.reload();
        return;
      }
      applyServerErrors(result, setError);
      setFailure(result.code);
      if (result.code !== "UNEXPECTED") setIdempotencyKey(crypto.randomUUID());
      if (["CART_CHANGED", "INSUFFICIENT_STOCK", "PRODUCT_UNAVAILABLE"].includes(result.code)) {
        router.refresh();
        const fresh = props.buyNow
          ? await quoteBuyNowAction(props.buyNow, quote.coupon?.code ?? null)
          : await setCouponAction(quote.coupon?.code ?? null);
        if (fresh.ok) setQuote(fresh.data);
      }
    },
    () => setInvalid(true),
  );

  const addressPicker = (section: "billing" | "shipping") =>
    props.addresses.length > 0 && (
      <Field label={m.checkout.savedAddress}>
        {(field) => (
          <Select
            {...field}
            defaultValue={section === "billing" ? (preset?.id ?? "") : ""}
            onChange={(event) => {
              const address =
                props.addresses.find((item) => item.id === event.target.value) ?? EMPTY_ADDRESS;
              for (const key of ADDRESS_KEYS) {
                setValue(`${section}.${key}`, address[key], { shouldValidate: false });
              }
              if (section === "shipping") {
                setValue("shipping.fullName", address.fullName);
                setValue("shipping.phone", address.phone);
              }
            }}
          >
            {props.addresses.map((address) => (
              <option key={address.id} value={address.id}>
                {address.title}: {address.line1}, {address.district} / {address.city}
              </option>
            ))}
            <option value="">{m.checkout.newAddress}</option>
          </Select>
        )}
      </Field>
    );

  const busy = isSubmitting || redirecting;
  return (
    <form onSubmit={submit} noValidate className="grid gap-12 lg:grid-cols-[1fr_24rem] lg:gap-16">
      <div className="grid content-start gap-12">
        <Section title={m.checkout.customer}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={m.checkout.fullName} error={errors.fullName?.message}>
              {(field) => <Input {...field} {...register("fullName")} autoComplete="name" />}
            </Field>
            <Field label={m.checkout.phone} error={errors.phone?.message}>
              {(field) => (
                <Input
                  {...field}
                  {...register("phone")}
                  type="tel"
                  autoComplete="tel"
                  placeholder="0532 000 00 00"
                />
              )}
            </Field>
            <Field label={m.checkout.email}>
              {(field) => <Input {...field} value={props.customer.email} disabled readOnly />}
            </Field>
            {props.needsIdentityNumber && (
              <Field
                label={m.checkout.identityNumber}
                error={errors.identityNumber?.message}
                hint={m.checkout.identityHint}
              >
                {(field) => (
                  <Input
                    {...field}
                    {...register("identityNumber")}
                    inputMode="numeric"
                    maxLength={11}
                    autoComplete="off"
                  />
                )}
              </Field>
            )}
          </div>
        </Section>

        <Section title={m.checkout.billing}>
          {addressPicker("billing")}
          <AddressFields
            register={register}
            prefix="billing."
            section="billing"
            errorOf={(key) => errors.billing?.[key]?.message}
          />
          <CheckboxField label={m.checkout.corporate}>
            {(field) => (
              <Checkbox
                {...field}
                checked={corporate}
                onChange={(event) => setCorporate(event.target.checked)}
              />
            )}
          </CheckboxField>
          {corporate && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={m.checkout.companyName}
                error={errors.billing?.companyName?.message}
                className="sm:col-span-2"
              >
                {(field) => (
                  <Input
                    {...field}
                    {...register("billing.companyName")}
                    autoComplete="billing organization"
                  />
                )}
              </Field>
              <Field label={m.checkout.taxOffice} error={errors.billing?.taxOffice?.message}>
                {(field) => <Input {...field} {...register("billing.taxOffice")} />}
              </Field>
              <Field label={m.checkout.taxNumber} error={errors.billing?.taxNumber?.message}>
                {(field) => (
                  <Input
                    {...field}
                    {...register("billing.taxNumber")}
                    inputMode="numeric"
                    maxLength={11}
                  />
                )}
              </Field>
            </div>
          )}
        </Section>

        {quote.requiresShipping ? (
          <Section title={m.checkout.shipping}>
            <CheckboxField label={m.checkout.shippingSame}>
              {(field) => <Checkbox {...field} {...register("shippingSameAsBilling")} />}
            </CheckboxField>
            {!sameAddress && (
              <>
                {addressPicker("shipping")}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={m.checkout.fullName} error={errors.shipping?.fullName?.message}>
                    {(field) => (
                      <Input
                        {...field}
                        {...register("shipping.fullName")}
                        autoComplete="shipping name"
                      />
                    )}
                  </Field>
                  <Field label={m.checkout.phone} error={errors.shipping?.phone?.message}>
                    {(field) => (
                      <Input
                        {...field}
                        {...register("shipping.phone")}
                        type="tel"
                        autoComplete="shipping tel"
                      />
                    )}
                  </Field>
                </div>
                <AddressFields
                  register={register}
                  prefix="shipping."
                  section="shipping"
                  errorOf={(key) => errors.shipping?.[key]?.message}
                />
              </>
            )}
            <Field label={m.checkout.note} error={errors.note?.message} optional>
              {(field) => <Textarea {...field} {...register("note")} maxLength={500} />}
            </Field>
          </Section>
        ) : (
          <Alert>{m.checkout.digitalNote}</Alert>
        )}

        <Section title={m.checkout.payment}>
          <div className="flex gap-4 rounded-sm border border-input p-4">
            {props.mockPayments ? (
              <FlaskConical className="mt-0.5 size-5 shrink-0" aria-hidden />
            ) : (
              <CreditCard className="mt-0.5 size-5 shrink-0" aria-hidden />
            )}
            <div>
              <p className="font-medium">
                {props.mockPayments ? m.checkout.mockTitle : m.checkout.iyzicoTitle}
              </p>
              <p className="text-muted-foreground">
                {props.mockPayments ? m.checkout.mockBody : m.checkout.iyzicoBody}
              </p>
            </div>
          </div>
        </Section>
      </div>

      <aside
        className="grid content-start gap-6 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:p-1"
        aria-label={m.summary.title}
      >
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl">{m.summary.title}</h2>
          {!props.buyNow && (
            <Link href="/cart" className="underline underline-offset-4">
              {m.checkout.editCart}
            </Link>
          )}
        </div>
        <ul className="grid gap-3">
          {quote.lines.map((line) => (
            <li
              key={line.productId}
              className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3"
            >
              <ProductImage src={line.imageUrl} alt="" sizes="56px" />
              <span>
                {line.name}
                <span className="text-muted-foreground"> × {line.quantity}</span>
              </span>
              <span>{money(line.totalMinor, quote.currency)}</span>
            </li>
          ))}
        </ul>
        {props.couponsEnabled && (
          <CouponForm
            coupon={quote.coupon}
            apply={async (code) => {
              const result = props.buyNow
                ? await quoteBuyNowAction(props.buyNow, code)
                : await setCouponAction(code);
              if (!result.ok) return result;
              const error = result.data.coupon?.error;
              if (error) return { ok: false, code: error };
              setQuote(result.data);
              return result;
            }}
          />
        )}
        <TotalsList totals={quote} />
        <fieldset className="grid gap-4 border-t pt-5">
          <legend className="sr-only">{m.checkout.agreements}</legend>
          <Agreement
            text={m.checkout.agreePreInformation}
            href="/distance-sales-agreement#on-bilgilendirme"
            error={errors.agreements?.preInformation?.message}
          >
            {(field) => <Checkbox {...field} {...register("agreements.preInformation")} />}
          </Agreement>
          <Agreement
            text={m.checkout.agreeDistanceSales}
            href="/distance-sales-agreement"
            error={errors.agreements?.distanceSales?.message}
          >
            {(field) => <Checkbox {...field} {...register("agreements.distanceSales")} />}
          </Agreement>
        </fieldset>
        {failure && <Alert tone="error">{errorText(failure)}</Alert>}
        {invalid && !failure && <Alert tone="error">{m.checkout.fixErrors}</Alert>}
        <Button type="submit" size="lg" pending={busy} disabled={!quote.canCheckout}>
          {redirecting
            ? m.checkout.redirecting
            : fill(m.checkout.pay, { amount: money(quote.totalMinor, quote.currency) })}
        </Button>
      </aside>
    </form>
  );
}

function pick(address: AddressFieldsInput) {
  const { city, district, neighborhood, line1, postalCode } = address;
  return { city, district, neighborhood, line1, postalCode };
}

function Section(props: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-5">
      <h2 className="border-b pb-3 text-xl">{props.title}</h2>
      {props.children}
    </section>
  );
}

function Agreement(props: {
  text: string;
  href: string;
  error: string | undefined;
  children: Parameters<typeof CheckboxField>[0]["children"];
}) {
  const { m } = useI18n();
  return (
    <CheckboxField
      error={props.error}
      label={
        <>
          {props.text}{" "}
          <a href={props.href} target="_blank" className="underline underline-offset-4">
            {m.checkout.read}
          </a>
        </>
      }
    >
      {props.children}
    </CheckboxField>
  );
}
