import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { MOCK_SESSION_COOKIE } from "@/features/auth/constants";
import { getEnv } from "@/lib/env";
import { buildContentSecurityPolicy } from "@/lib/security/csp";

const PROTECTED = /^\/(account|admin|checkout)(\/|$)/;
const NO_STORE = ["cache-control", "expires", "pragma"];

/**
 * Runs before every page. It refreshes the Supabase session, sets the Content
 * Security Policy, and sends signed-out visitors to the login page early.
 *
 * This is a convenience, not the security boundary: every page, action and
 * route handler verifies the user again on the server.
 */
export async function proxy(request: NextRequest) {
  const env = getEnv();
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildContentSecurityPolicy({
    nonce,
    isDevelopment: env.NODE_ENV !== "production",
    isHttps: env.APP_URL.startsWith("https://"),
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
  });

  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", csp);
    const next = NextResponse.next({ request: { headers } });
    next.headers.set("content-security-policy", csp);
    return next;
  };

  let response = forward();
  let signedIn = false;

  if (env.AUTH_PROVIDER === "supabase") {
    const supabase = createServerClient(
      env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(cookiesToSet, headers) {
            for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
            response = forward();
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options);
            }
            // Keeps shared caches from storing a response that sets a session.
            for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
          },
        },
      },
    );
    // Do not add code between creating the client and this call.
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims);
  } else {
    signedIn = request.cookies.has(MOCK_SESSION_COOKIE);
  }

  if (!signedIn && PROTECTED.test(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    for (const name of NO_STORE) {
      const value = response.headers.get(name);
      if (value) redirect.headers.set(name, value);
    }
    return redirect;
  }
  return response;
}

export const config = {
  // API routes authenticate themselves. Payment callbacks must not depend on cookies.
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|avif|ico|txt|xml)$).*)",
  ],
};
