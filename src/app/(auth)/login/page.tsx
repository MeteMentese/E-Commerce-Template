import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { GoogleButton } from "@/components/auth/google-button";
import { LoginForm } from "@/components/auth/login-form";
import { isFeatureEnabled } from "@/config/site";
import { getCurrentUser } from "@/features/auth/session";
import { getMessages } from "@/i18n/server";
import { getEnv } from "@/lib/env";
import { safeRedirectPath } from "@/lib/security/redirect";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).auth.loginTitle };
}

export default async function LoginPage(props: PageProps<"/login">) {
  const { next: rawNext, error } = await props.searchParams;
  const next = safeRedirectPath(rawNext);
  if (await getCurrentUser()) redirect(next);
  const m = await getMessages();
  return (
    <AuthPanel title={m.auth.loginTitle}>
      {isFeatureEnabled("googleLogin") && <GoogleButton next={next} />}
      <LoginForm
        next={next}
        mock={getEnv().AUTH_PROVIDER === "mock"}
        linkError={error === "link" || error === "oauth" ? error : null}
      />
    </AuthPanel>
  );
}
