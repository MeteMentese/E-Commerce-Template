"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { loginAction } from "@/features/auth/actions";
import { MOCK_ACCOUNTS } from "@/features/auth/constants";
import { applyServerErrors } from "@/hooks/use-form-errors";
import { useI18n } from "@/i18n/client";
import type { ErrorCode } from "@/lib/utils/errors";
import { loginSchema } from "@/schemas/auth";
import { continueAfterLogin } from "./after-login";

type Values = z.input<typeof loginSchema>;

export function LoginForm(props: {
  next: string;
  mock: boolean;
  linkError: "link" | "oauth" | null;
}) {
  const { m, errorText } = useI18n();
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const [leaving, setLeaving] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const signIn = async (values: Values) => {
    setFailure(null);
    const result = await loginAction(values, props.next);
    if (!result.ok) {
      applyServerErrors(result, setError);
      setFailure(result.code);
      return;
    }
    setLeaving(true);
    await continueAfterLogin(result.data.redirectTo);
  };
  const busy = isSubmitting || leaving;

  return (
    <div className="grid gap-6">
      {props.linkError && (
        <Alert tone="error">
          {props.linkError === "link" ? m.auth.linkExpired : m.auth.oauthFailed}
        </Alert>
      )}
      {props.mock && (
        <Alert tone="warning" title={m.auth.mockTitle}>
          <p>{m.auth.mockBody}</p>
          <div className="flex flex-wrap gap-2">
            {(["customer", "admin"] as const).map((role) => (
              <Button
                key={role}
                size="sm"
                variant="outline"
                className="text-foreground"
                disabled={busy}
                onClick={() => signIn({ email: MOCK_ACCOUNTS[role].email, password: "" })}
              >
                {role === "customer" ? m.auth.mockCustomer : m.auth.mockAdmin}
              </Button>
            ))}
          </div>
        </Alert>
      )}
      <form onSubmit={handleSubmit(signIn)} noValidate className="grid gap-5">
        <Field label={m.auth.email} error={errors.email?.message}>
          {(control) => (
            <Input {...control} {...register("email")} type="email" autoComplete="email" />
          )}
        </Field>
        {!props.mock && (
          <Field label={m.auth.password} error={errors.password?.message}>
            {(control) => (
              <Input
                {...control}
                {...register("password")}
                type="password"
                autoComplete="current-password"
              />
            )}
          </Field>
        )}
        {failure && <Alert tone="error">{errorText(failure)}</Alert>}
        <Button type="submit" pending={busy}>
          {m.auth.login}
        </Button>
      </form>
      <div className="flex flex-wrap justify-between gap-3">
        <p>
          {m.auth.noAccount}{" "}
          <Link
            href={`/register?next=${encodeURIComponent(props.next)}`}
            className="underline underline-offset-4"
          >
            {m.auth.register}
          </Link>
        </p>
        {!props.mock && (
          <Link href="/forgot-password" className="underline underline-offset-4">
            {m.auth.forgotLink}
          </Link>
        )}
      </div>
    </div>
  );
}
