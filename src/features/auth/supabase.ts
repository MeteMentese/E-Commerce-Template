import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/security/logger";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";
import type { AuthGateway } from "./gateway";

type AuthFailure = { code?: string | undefined; status?: number | undefined };

function toAppError(error: AuthFailure): AppError {
  switch (error.code) {
    case "invalid_credentials":
    case "user_not_found":
      return new AppError("INVALID_CREDENTIALS");
    case "email_not_confirmed":
      return new AppError("EMAIL_NOT_CONFIRMED");
    case "weak_password":
    case "same_password":
      return new AppError("WEAK_PASSWORD");
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return new AppError("RATE_LIMITED");
  }
  if (error.status === 429) return new AppError("RATE_LIMITED");
  logger.warn("auth.supabase_error", { supabaseCode: error.code, status: error.status });
  return new AppError("UNEXPECTED");
}

/** full_name is user-editable metadata: fine as a display name, never for access. */
function displayName(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object") return "";
  const name = "full_name" in metadata ? metadata.full_name : undefined;
  return typeof name === "string" ? name.trim().slice(0, 120) : "";
}

export const supabaseGateway: AuthGateway = {
  async getIdentity(options) {
    const supabase = await createSupabaseServerClient();
    if (options?.fresh) {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user?.email || data.user.is_anonymous) return null;
      return {
        provider: "SUPABASE",
        authId: data.user.id,
        email: data.user.email,
        name: displayName(data.user.user_metadata),
      };
    }
    // getClaims() verifies the token's signature. getSession() does not.
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (!claims?.sub || !claims.email || claims.is_anonymous) return null;
    return {
      provider: "SUPABASE",
      authId: claims.sub,
      email: claims.email,
      name: displayName(claims.user_metadata),
    };
  },

  async signUp({ email, password, name }) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: `${getEnv().APP_URL}/auth/confirm`,
      },
    });
    // With email confirmation on, Supabase answers the same way for addresses
    // that already exist, so registration does not reveal who has an account.
    if (error) {
      if (error.code === "user_already_exists") return "CONFIRM_EMAIL";
      throw toAppError(error);
    }
    return data.session ? "SIGNED_IN" : "CONFIRM_EMAIL";
  },

  async signIn({ email, password }) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw toAppError(error);
  },

  async signOut() {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" });
  },

  async sendPasswordReset(email) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${getEnv().APP_URL}/auth/confirm?next=/reset-password`,
    });
    if (error && toAppError(error).code === "RATE_LIMITED") throw new AppError("RATE_LIMITED");
  },

  async updatePassword(password) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw toAppError(error);
    await supabase.auth.signOut({ scope: "others" });
  },

  async hasPassword() {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.identities?.some((identity) => identity.provider === "email") ?? false;
  },

  async confirmPassword(email, password) {
    // A throwaway client, so the visitor's own session is left alone.
    const env = getEnv();
    const probe = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { error } = await probe.auth.signInWithPassword({ email, password });
    if (error) throw toAppError(error);
    await probe.auth.signOut({ scope: "local" });
  },

  async deleteIdentity(authId) {
    const { error } = await createSupabaseAdminClient().auth.admin.deleteUser(authId);
    if (error) throw toAppError(error);
  },

  async googleUrl(next) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${getEnv().APP_URL}/auth/callback?next=${encodeURIComponent(next)}`,
        skipBrowserRedirect: true,
      },
    });
    if (error || !data.url) throw new AppError("UNEXPECTED");
    return data.url;
  },
};
