"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { updateProfileAction } from "@/features/users/actions";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n/client";
import { profileSchema } from "@/schemas/user";

type Values = z.input<typeof profileSchema>;

export function ProfileForm(props: { fullName: string; phone: string; email: string }) {
  const { m, errorText } = useI18n();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values, unknown, z.output<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: props.fullName, phone: props.phone },
  });
  return (
    <form
      noValidate
      className="grid max-w-xl gap-5"
      onSubmit={handleSubmit(async (values) => {
        const result = await updateProfileAction({ ...values, phone: values.phone ?? "" });
        if (result.ok) {
          toast.success(m.common.saved);
          return;
        }
        applyServerErrors(result, setError);
        toast.error(errorText(result.code));
      })}
    >
      <Field label={m.checkout.fullName} error={errors.fullName?.message}>
        {(control) => <Input {...control} {...register("fullName")} autoComplete="name" />}
      </Field>
      <Field label={m.checkout.phone} error={errors.phone?.message} optional>
        {(control) => (
          <Input
            {...control}
            {...register("phone")}
            type="tel"
            autoComplete="tel"
            placeholder="0532 000 00 00"
          />
        )}
      </Field>
      <Field label={m.auth.email} hint={m.account.emailLocked}>
        {(control) => <Input {...control} value={props.email} disabled readOnly />}
      </Field>
      <Button type="submit" className="justify-self-start" pending={isSubmitting}>
        {m.common.save}
      </Button>
    </form>
  );
}
