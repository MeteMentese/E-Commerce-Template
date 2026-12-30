import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { NewPasswordForm } from "@/components/auth/password-forms";
import { Alert } from "@/components/ui/alert";
import { getCurrentUser } from "@/features/auth/session";
import { getMessages } from "@/i18n/server";
import { getEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.resetTitle };
}

/** Reached through the emailed link, which starts a session in /auth/confirm. */
export default async function ResetPasswordPage() {
  const m = await getMessages();
  const mock = getEnv().AUTH_PROVIDER === "mock";
  if (!mock && !(await getCurrentUser())) redirect("/forgot-password");
  return (
    <AuthPanel title={m.auth.resetTitle}>
      {mock ? (
        <Alert tone="warning">{m.errors.NOT_AVAILABLE_IN_MOCK_MODE}</Alert>
      ) : (
        <NewPasswordForm redirectTo="/account" />
      )}
    </AuthPanel>
  );
}
