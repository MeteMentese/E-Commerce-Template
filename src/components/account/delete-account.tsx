"use client";

import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { deleteAccountAction } from "@/features/users/actions";
import { useI18n } from "@/i18n/client";
import type { ErrorCode } from "@/lib/utils/errors";
import { fill } from "@/lib/utils/text";

export function DeleteAccount(props: { email: string; hasPassword: boolean }) {
  const { m, errorText } = useI18n();
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const [pending, start] = useTransition();
  const matches = confirmation.trim().toLowerCase() === props.email.toLowerCase();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="destructive">{m.account.deleteButton}</Button>
      </DialogTrigger>
      <DialogContent title={m.account.deleteTitle} description={m.account.deleteBody}>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            start(async () => {
              const result = await deleteAccountAction({ confirmation, password });
              if (result.ok) window.location.assign("/");
              else setFailure(result.code);
            });
          }}
        >
          <Field label={fill(m.account.deleteConfirm, { email: props.email })}>
            {(control) => (
              <Input
                {...control}
                value={confirmation}
                autoComplete="off"
                onChange={(event) => setConfirmation(event.target.value)}
              />
            )}
          </Field>
          {props.hasPassword && (
            <Field label={m.auth.password}>
              {(control) => (
                <Input
                  {...control}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </Field>
          )}
          {failure && <Alert tone="error">{errorText(failure)}</Alert>}
          <Button
            type="submit"
            variant="destructive"
            pending={pending}
            disabled={!matches || (props.hasPassword && !password)}
          >
            {m.account.deleteButton}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
