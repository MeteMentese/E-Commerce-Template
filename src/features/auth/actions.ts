"use server";

import { isFeatureEnabled } from "@/config/site";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { safeRedirectPath } from "@/lib/security/redirect";
import { getClientIp } from "@/lib/security/request";
import { getEnv } from "@/lib/env";
import { parseInput, runAction } from "@/lib/utils/action";
import { AppError } from "@/lib/utils/errors";
import {
  forgotPasswordSchema,
  loginSchema,
  mockRegisterSchema,
  newPasswordSchema,
  registerSchema,
} from "@/schemas/auth";
import { getAuthGateway } from "./gateway";
import { requireUser } from "./session";

export async function loginAction(input: unknown, next?: string) {
  return runAction("login", async () => {
    const data = parseInput(loginSchema, input);
    await enforceRateLimit("login", `ip:${await getClientIp()}`, `email:${data.email}`);
    await getAuthGateway().signIn(data);
    return { redirectTo: safeRedirectPath(next) };
  });
}

export async function registerAction(input: unknown, next?: string) {
  return runAction("register", async () => {
    const mock = getEnv().AUTH_PROVIDER === "mock";
    const data = parseInput(mock ? mockRegisterSchema : registerSchema, input);
    await enforceRateLimit("register", `ip:${await getClientIp()}`);
    const status = await getAuthGateway().signUp({
      email: data.email,
      password: data.password,
      name: data.fullName,
    });
    return { status, redirectTo: safeRedirectPath(next) };
  });
}

export async function logoutAction() {
  return runAction("logout", async () => {
    await getAuthGateway().signOut();
  });
}

/** Always reports success, so it cannot be used to find registered addresses. */
export async function forgotPasswordAction(input: unknown) {
  return runAction("forgotPassword", async () => {
    const { email } = parseInput(forgotPasswordSchema, input);
    await enforceRateLimit("passwordReset", `ip:${await getClientIp()}`, `email:${email}`);
    await getAuthGateway().sendPasswordReset(email);
  });
}

export async function updatePasswordAction(input: unknown) {
  return runAction("updatePassword", async () => {
    const user = await requireUser();
    await enforceRateLimit("account", user.id);
    const { password } = parseInput(newPasswordSchema, input);
    await getAuthGateway().updatePassword(password);
  });
}

export async function googleLoginAction(next?: string) {
  return runAction("googleLogin", async () => {
    if (!isFeatureEnabled("googleLogin")) throw new AppError("FEATURE_DISABLED");
    return { url: await getAuthGateway().googleUrl(safeRedirectPath(next)) };
  });
}
