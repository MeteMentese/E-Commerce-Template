import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { UserModel } from "@/generated/prisma/models";
import { getDb } from "@/lib/database/client";
import { enqueueEmail } from "@/lib/email/outbox";
import { AppError } from "@/lib/utils/errors";
import { getAuthGateway, type Identity } from "./gateway";

/**
 * Finds the application profile for a verified identity and creates it on first
 * use. The role is never read from the token or from user metadata.
 */
export async function resolveUser(identity: Identity): Promise<UserModel | null> {
  const db = getDb();
  const where = {
    authProvider_authId: { authProvider: identity.provider, authId: identity.authId },
  };
  let user = await db.user.findUnique({ where });
  if (!user) {
    // Mock profiles are created only by registering or seeding.
    if (identity.provider === "MOCK") return null;
    user = await db.user.upsert({
      where,
      create: {
        authProvider: identity.provider,
        authId: identity.authId,
        email: identity.email,
        fullName: identity.name,
      },
      update: {},
    });
    await enqueueEmail(db, {
      template: "welcome",
      data: { name: user.fullName },
      dedupeKey: `welcome:${user.id}`,
      recipient: user.email,
      locale: user.locale,
    });
  }
  if (user.deletedAt) return null;
  if (user.email !== identity.email) {
    user = await db.user.update({ where: { id: user.id }, data: { email: identity.email } });
  }
  return user;
}

/** Memoised per request. */
export const getCurrentUser = cache(async (): Promise<UserModel | null> => {
  const identity = await getAuthGateway().getIdentity();
  return identity ? resolveUser(identity) : null;
});

const getFreshUser = cache(async (): Promise<UserModel | null> => {
  const identity = await getAuthGateway().getIdentity({ fresh: true });
  return identity ? resolveUser(identity) : null;
});

/** For Server Actions and route handlers. */
export async function requireUser(): Promise<UserModel> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHENTICATED");
  return user;
}

export async function requireAdmin(): Promise<UserModel> {
  const user = await getFreshUser();
  if (!user) throw new AppError("UNAUTHENTICATED");
  if (user.role !== "ADMIN") throw new AppError("FORBIDDEN");
  return user;
}

/** For pages. */
export async function requireUserPage(next: string): Promise<UserModel> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Customers get a 404, so the admin area is not advertised. */
export async function requireAdminPage(): Promise<UserModel> {
  const user = await getFreshUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN") notFound();
  return user;
}
