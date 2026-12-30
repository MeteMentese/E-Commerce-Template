"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { forgotPasswordAction, updatePasswordAction } from "@/features/auth/actions";
import { useI18n } from "@/i18n/client";
import type { ErrorCode } from "@/lib/utils/errors";
import { forgotPasswordSchema, newPasswordSchema } from "@/schemas/auth";

export function ForgotPasswordForm() {
  const { m, errorText } = useI18n();
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });
  if (sent) return <Alert>{m.auth.linkSent}</Alert>;
  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={handleSubmit(async (values) => {
        const result = await forgotPasswordAction(values);
        if (result.ok) setSent(true);
        else setFailure(result.code);
      })}
    >
      <Field label={m.auth.email} error={errors.email?.message}>
        {(control) => (
          <Input {...control} {...register("email")} type="email" autoComplete="email" />
        )}
      </Field>
      {failure && <Alert tone="error">{errorText(failure)}</Alert>}
      <Button type="submit" pending={isSubmitting}>
        {m.auth.sendLink}
      </Button>
    </form>
  );
}

export function NewPasswordForm({ redirectTo }: { redirectTo?: string }) {
  const { m, errorText } = useI18n();
  const router = useRouter();
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof newPasswordSchema>>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: "", confirmation: "" },
  });
  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={handleSubmit(async (values) => {
        setFailure(null);
        const result = await updatePasswordAction(values);
        if (!result.ok) {
          setFailure(result.code);
          return;
        }
        toast.success(m.auth.passwordUpdated);
        reset();
        if (redirectTo) router.push(redirectTo);
      })}
    >
      <Field label={m.auth.newPassword} error={errors.password?.message} hint={m.auth.passwordHint}>
        {(control) => (
          <Input
            {...control}
            {...register("password")}
            type="password"
            autoComplete="new-password"
          />
        )}
      </Field>
      <Field label={m.auth.confirmation} error={errors.confirmation?.message}>
        {(control) => (
          <Input
            {...control}
            {...register("confirmation")}
            type="password"
            autoComplete="new-password"
          />
        )}
      </Field>
      {failure && <Alert tone="error">{errorText(failure)}</Alert>}
      <Button type="submit" pending={isSubmitting}>
        {m.auth.updatePassword}
      </Button>
    </form>
  );
}
