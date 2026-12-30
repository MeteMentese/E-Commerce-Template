"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input } from "@/components/ui/input";
import { registerAction } from "@/features/auth/actions";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n/client";
import type { ErrorCode } from "@/lib/utils/errors";
import { fill } from "@/lib/utils/text";
import { mockRegisterSchema, registerSchema } from "@/schemas/auth";
import { continueAfterLogin } from "./after-login";

type Values = z.input<typeof registerSchema>;

export function RegisterForm(props: { next: string; mock: boolean }) {
  const { m, errorText } = useI18n();
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(props.mock ? mockRegisterSchema : registerSchema),
    defaultValues: { fullName: "", email: "", password: "", acceptTerms: false as never },
  });

  if (confirmEmail) {
    return (
      <Alert title={m.auth.confirmEmailTitle}>
        {fill(m.auth.confirmEmailBody, { email: confirmEmail })}
      </Alert>
    );
  }
  return (
    <div className="grid gap-6">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={handleSubmit(async (values) => {
          setFailure(null);
          const result = await registerAction(values, props.next);
          if (!result.ok) {
            applyServerErrors(result, setError);
            setFailure(result.code);
          } else if (result.data.status === "CONFIRM_EMAIL") {
            setConfirmEmail(values.email);
          } else {
            await continueAfterLogin(result.data.redirectTo);
          }
        })}
      >
        <Field label={m.checkout.fullName} error={errors.fullName?.message}>
          {(control) => <Input {...control} {...register("fullName")} autoComplete="name" />}
        </Field>
        <Field
          label={m.auth.email}
          error={errors.email?.message}
          hint={props.mock ? m.auth.mockRegister : undefined}
        >
          {(control) => (
            <Input {...control} {...register("email")} type="email" autoComplete="email" />
          )}
        </Field>
        {!props.mock && (
          <Field
            label={m.auth.password}
            error={errors.password?.message}
            hint={m.auth.passwordHint}
          >
            {(control) => (
              <Input
                {...control}
                {...register("password")}
                type="password"
                autoComplete="new-password"
              />
            )}
          </Field>
        )}
        <CheckboxField
          error={errors.acceptTerms?.message}
          label={
            <>
              {m.auth.acceptTerms}{" "}
              <a href="/terms" target="_blank" className="underline underline-offset-4">
                {m.checkout.read}
              </a>{" "}
              <a href="/kvkk" target="_blank" className="underline underline-offset-4">
                KVKK
              </a>
            </>
          }
        >
          {(control) => <Checkbox {...control} {...register("acceptTerms")} />}
        </CheckboxField>
        {failure && <Alert tone="error">{errorText(failure)}</Alert>}
        <Button type="submit" pending={isSubmitting}>
          {m.auth.register}
        </Button>
      </form>
      <p>
        {m.auth.hasAccount}{" "}
        <Link
          href={`/login?next=${encodeURIComponent(props.next)}`}
          className="underline underline-offset-4"
        >
          {m.auth.login}
        </Link>
      </p>
    </div>
  );
}
