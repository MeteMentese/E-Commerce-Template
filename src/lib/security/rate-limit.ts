import "server-only";
import { getDb } from "@/lib/database/client";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/utils/errors";
import { hmacSha256Hex } from "./hash";

/**
 * Durable fixed-window limits stored in PostgreSQL, so they hold across every
 * server instance without extra infrastructure. The upsert is atomic.
 */
export const RATE_LIMITS = {
  login: { limit: 10, windowSeconds: 15 * 60 },
  register: { limit: 5, windowSeconds: 60 * 60 },
  passwordReset: { limit: 5, windowSeconds: 60 * 60 },
  account: { limit: 20, windowSeconds: 60 * 60 },
  cart: { limit: 120, windowSeconds: 60 },
  coupon: { limit: 15, windowSeconds: 10 * 60 },
  checkout: { limit: 10, windowSeconds: 10 * 60 },
  paymentCallback: { limit: 60, windowSeconds: 60 },
  webhook: { limit: 300, windowSeconds: 60 },
  orderStatus: { limit: 60, windowSeconds: 60 },
  download: { limit: 30, windowSeconds: 60 * 60 },
  refund: { limit: 30, windowSeconds: 60 * 60 },
  upload: { limit: 60, windowSeconds: 60 * 60 },
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

export async function consumeRateLimit(name: RateLimitName, subject: string): Promise<boolean> {
  const { limit, windowSeconds } = RATE_LIMITS[name];
  const now = Date.now();
  const windowId = BigInt(Math.floor(now / (windowSeconds * 1000)));
  // The subject may be an IP or an email address, so only a keyed hash is kept.
  const key = `${name}:${hmacSha256Hex(getEnv().HASH_SECRET, subject).slice(0, 32)}`;
  const expiresAt = new Date(now + windowSeconds * 2000);

  const rows = await getDb().$queryRaw<{ count: number }[]>`
    INSERT INTO "rate_limit_buckets" ("key", "window_id", "count", "expires_at")
    VALUES (${key}, ${windowId}, 1, ${expiresAt})
    ON CONFLICT ("key", "window_id")
    DO UPDATE SET "count" = "rate_limit_buckets"."count" + 1
    RETURNING "count"`;
  return (rows[0]?.count ?? 1) <= limit;
}

export async function enforceRateLimit(name: RateLimitName, ...subjects: (string | null)[]) {
  for (const subject of subjects) {
    if (subject && !(await consumeRateLimit(name, subject))) throw new AppError("RATE_LIMITED");
  }
}

export async function deleteExpiredRateLimits() {
  await getDb().rateLimitBucket.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
