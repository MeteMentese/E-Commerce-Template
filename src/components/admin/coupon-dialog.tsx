"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { saveCouponAction, setCouponActiveAction } from "@/features/admin/actions";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useAdminMessages, useI18n } from "@/i18n/client";
import { couponFormSchema, type CouponFormInput } from "@/schemas/admin";

type Coupon = CouponFormInput & { id: string };

export function CouponDialog({ coupon }: { coupon: Coupon | null }) {
  const m = useAdminMessages();
  const { m: shop } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {coupon ? (
          <Button variant="link" size="inline">
            {shop.common.edit}
          </Button>
        ) : (
          <Button>{m.newCoupon}</Button>
        )}
      </DialogTrigger>
      <DialogContent title={coupon ? m.editCoupon : m.newCoupon}>
        <CouponForm coupon={coupon} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CouponForm({ coupon, onSaved }: { coupon: Coupon | null; onSaved: () => void }) {
  const m = useAdminMessages();
  const { m: shop, errorText } = useI18n();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CouponFormInput>({
    resolver: zodResolver(couponFormSchema, undefined, { raw: true }) as never,
    defaultValues: coupon ?? {
      code: "",
      type: "PERCENTAGE",
      value: "",
      minOrder: "",
      usageLimit: "",
      perUserLimit: "1",
      startsAt: "",
      expiresAt: "",
      isActive: true,
    },
  });
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={handleSubmit(async (values) => {
        const result = await saveCouponAction(coupon?.id ?? null, values);
        if (result.ok) {
          toast.success(shop.common.saved);
          onSaved();
          return;
        }
        applyServerErrors(result, setError);
        toast.error(errorText(result.code));
      })}
    >
      <Field label={m.couponCode} error={errors.code?.message} className="sm:col-span-2">
        {(control) => (
          <Input {...control} {...register("code")} autoComplete="off" className="uppercase" />
        )}
      </Field>
      <Field label={m.couponType}>
        {(control) => (
          <Select {...control} {...register("type")}>
            <option value="PERCENTAGE">{m.couponTypes.PERCENTAGE}</option>
            <option value="FIXED_AMOUNT">{m.couponTypes.FIXED_AMOUNT}</option>
          </Select>
        )}
      </Field>
      <Field label={m.couponValue} error={errors.value?.message} hint={m.couponValueHint}>
        {(control) => <Input {...control} {...register("value")} inputMode="decimal" />}
      </Field>
      <Field label={m.minOrder} error={errors.minOrder?.message} optional className="sm:col-span-2">
        {(control) => <Input {...control} {...register("minOrder")} inputMode="decimal" />}
      </Field>
      <Field label={m.usageLimit} error={errors.usageLimit?.message} hint={m.limitHint} optional>
        {(control) => <Input {...control} {...register("usageLimit")} inputMode="numeric" />}
      </Field>
      <Field label={m.perUserLimit} error={errors.perUserLimit?.message} optional>
        {(control) => <Input {...control} {...register("perUserLimit")} inputMode="numeric" />}
      </Field>
      <Field label={m.startsAt} error={errors.startsAt?.message} optional>
        {(control) => <Input {...control} {...register("startsAt")} type="date" />}
      </Field>
      <Field label={m.expiresAt} error={errors.expiresAt?.message} optional>
        {(control) => <Input {...control} {...register("expiresAt")} type="date" />}
      </Field>
      <CheckboxField label={m.active}>
        {(control) => <Checkbox {...control} {...register("isActive")} />}
      </CheckboxField>
      <Button type="submit" pending={isSubmitting} className="justify-self-end">
        {shop.common.save}
      </Button>
    </form>
  );
}

export function CouponActiveButton({ id, isActive }: { id: string; isActive: boolean }) {
  const m = useAdminMessages();
  const { errorText } = useI18n();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="link"
      size="inline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await setCouponActiveAction(id, !isActive);
          if (result.ok) toast.success(m.statusChanged);
          else toast.error(errorText(result.code));
        })
      }
    >
      {isActive ? m.deactivateCoupon : m.activateCoupon}
    </Button>
  );
}
