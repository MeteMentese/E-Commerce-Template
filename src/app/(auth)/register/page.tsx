import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { GoogleButton } from "@/components/auth/google-button";
import { RegisterForm } from "@/components/auth/register-form";
import { isFeatureEnabled } from "@/config/site";
import { getCurrentUser } from "@/features/auth/session";
import { getMessages } from "@/i18n/server";
import { getEnv } from "@/lib/env";
import { safeRedirectPath } from "@/lib/security/redirect";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.registerTitle };
}

export default async function RegisterPage(props: PageProps<"/register">) {
  const next = safeRedirectPath((await props.searchParams).next);
  if (await getCurrentUser()) redirect(next);
  const m = await getMessages();
  return (
    <AuthPanel title={m.auth.registerTitle}>
      {isFeatureEnabled("googleLogin") && <GoogleButton next={next} />}
      <RegisterForm next={next} mock={getEnv().AUTH_PROVIDER === "mock"} />
    </AuthPanel>
  );
}
