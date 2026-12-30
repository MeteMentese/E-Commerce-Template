import "server-only";
import { getEnv } from "@/lib/env";
import { mockGateway } from "./mock";
import { supabaseGateway } from "./supabase";

export type Identity = {
  provider: "SUPABASE" | "MOCK";
  /** auth.users.id. The only key used to find an application user. */
  authId: string;
  email: string;
  name: string;
};

export interface AuthGateway {
  /**
   * The verified identity of this request, or null. With `fresh` the auth
   * server is asked, so revoked sessions and deleted users are noticed at once.
   */
  getIdentity(options?: { fresh?: boolean }): Promise<Identity | null>;
  signUp(input: {
    email: string;
    password: string;
    name: string;
  }): Promise<"SIGNED_IN" | "CONFIRM_EMAIL">;
  signIn(input: { email: string; password: string }): Promise<void>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  /** Requires a session: a signed-in user or a followed recovery link. */
  updatePassword(password: string): Promise<void>;
  hasPassword(): Promise<boolean>;
  /** Throws INVALID_CREDENTIALS when the password is wrong. */
  confirmPassword(email: string, password: string): Promise<void>;
  deleteIdentity(authId: string): Promise<void>;
  googleUrl(next: string): Promise<string>;
}

export function getAuthGateway(): AuthGateway {
  return getEnv().AUTH_PROVIDER === "mock" ? mockGateway : supabaseGateway;
}
