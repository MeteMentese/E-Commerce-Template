import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { isFeatureEnabled } from "@/config/site";
import { getEnv } from "@/lib/env";
import { safeRedirectPath } from "@/lib/security/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** OAuth return address (Google). */
export async function GET(request: NextRequest) {
  if (getEnv().AUTH_PROVIDER !== "supabase" || !isFeatureEnabled("googleLogin")) {
    redirect("/login");
  }
  const code = request.nextUrl.searchParams.get("code");
  const supabase = await createSupabaseServerClient();
  const failed = !code || (await supabase.auth.exchangeCodeForSession(code)).error !== null;
  redirect(
    failed ? "/login?error=oauth" : safeRedirectPath(request.nextUrl.searchParams.get("next")),
  );
}
