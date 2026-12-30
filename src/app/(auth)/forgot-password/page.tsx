import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/auth-panel";
import { ForgotPasswordForm } from "@/components/auth/password-forms";
import { Alert } from "@/components/ui/alert";
import { getMessages } from "@/i18n/server";
import { getEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.forgotTitle };
}

export default async function ForgotPasswordPage() {
  const m = await getMessages();
  return (
    <AuthPanel title={m.auth.forgotTitle} body={m.auth.forgotBody}>
      {getEnv().AUTH_PROVIDER === "mock" ? (
        <Alert tone="warning">{m.errors.NOT_AVAILABLE_IN_MOCK_MODE}</Alert>
      ) : (
        <ForgotPasswordForm />
      )}
    </AuthPanel>
  );
}
