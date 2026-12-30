import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { safeRedirectPath } from "@/lib/security/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = [
  "signup",
  "email",
  "recovery",
  "email_change",
  "invite",
  "magiclink",
];

/** Target of the links in Supabase's emails. See docs/supabase-setup.md, step 4. */
export async function GET(request: NextRequest) {
  if (getEnv().AUTH_PROVIDER !== "supabase") redirect("/login");
  const params = request.nextUrl.searchParams;
  const supabase = await createSupabaseServerClient();
  const type = params.get("type") as EmailOtpType | null;
  const tokenHash = params.get("token_hash");
  const code = params.get("code");

  let verified = false;
  if (tokenHash && type && TYPES.includes(type)) {
    verified = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  } else if (code) {
    verified = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }
  if (!verified) redirect("/login?error=link");
  redirect(type === "recovery" ? "/reset-password" : safeRedirectPath(params.get("next")));
}
