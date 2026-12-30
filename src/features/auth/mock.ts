import "server-only";
import { cookies } from "next/headers";
import { getDb } from "@/lib/database/client";
import { getEnv } from "@/lib/env";
import { hmacSha256Hex, safeEqual } from "@/lib/security/hash";
import { AppError } from "@/lib/utils/errors";
import { MOCK_SESSION_COOKIE } from "./constants";
import type { AuthGateway } from "./gateway";
import { mockAuthId } from "./mock-id";

/**
 * Development sign-in without passwords. Isolation from real accounts:
 *  - parseEnv() refuses it in production and with a non-local database;
 *  - identities are stored as authProvider=MOCK, which Supabase sessions never
 *    match, and the other way round;
 *  - the check below runs on every single use.
 */
function assertMockAuth() {
  const env = getEnv();
  if (
    env.AUTH_PROVIDER !== "mock" ||
    env.ALLOW_MOCK_SERVICES !== "true" ||
    env.APP_MODE !== "development" ||
    process.env.NODE_ENV === "production"
  ) {
    throw new Error("Mock authentication is disabled");
  }
  return env;
}

function sign(payload: string) {
  return hmacSha256Hex(assertMockAuth().HASH_SECRET, `mock-session:${payload}`);
}

export function encodeMockSession(email: string): string {
  const payload = Buffer.from(JSON.stringify({ email }), "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeMockSession(value: string): { email: string } | null {
  const [payload, signature] = value.split(".");
  if (!payload || !signature || !safeEqual(sign(payload), signature)) return null;
  const data: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  return data && typeof data === "object" && "email" in data && typeof data.email === "string"
    ? { email: data.email }
    : null;
}

async function startSession(email: string) {
  (await cookies()).set(MOCK_SESSION_COOKIE, encodeMockSession(email), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
}

export const mockGateway: AuthGateway = {
  async getIdentity() {
    assertMockAuth();
    const cookie = (await cookies()).get(MOCK_SESSION_COOKIE)?.value;
    const session = cookie ? decodeMockSession(cookie) : null;
    if (!session) return null;
    return { provider: "MOCK", authId: mockAuthId(session.email), email: session.email, name: "" };
  },
  async signUp({ email, name }) {
    assertMockAuth();
    const authId = mockAuthId(email);
    const taken = await getDb().user.findUnique({
      where: { authProvider_authId: { authProvider: "MOCK", authId } },
    });
    if (taken) throw new AppError("EMAIL_TAKEN");
    await getDb().user.create({ data: { authProvider: "MOCK", authId, email, fullName: name } });
    await startSession(email);
    return "SIGNED_IN";
  },
  async signIn({ email }) {
    assertMockAuth();
    const user = await getDb().user.findUnique({
      where: { authProvider_authId: { authProvider: "MOCK", authId: mockAuthId(email) } },
    });
    if (!user || user.deletedAt) throw new AppError("INVALID_CREDENTIALS");
    await startSession(email);
  },
  async signOut() {
    (await cookies()).delete(MOCK_SESSION_COOKIE);
  },
  async sendPasswordReset() {
    throw new AppError("NOT_AVAILABLE_IN_MOCK_MODE");
  },
  async updatePassword() {
    throw new AppError("NOT_AVAILABLE_IN_MOCK_MODE");
  },
  async confirmPassword() {
    assertMockAuth();
  },
  async hasPassword() {
    return false;
  },
  async deleteIdentity() {
    assertMockAuth();
  },
  async googleUrl() {
    throw new AppError("NOT_AVAILABLE_IN_MOCK_MODE");
  },
};
