import "server-only";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";
import { createPgAdapter } from "./connection";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const env = getEnv();
  const adapter = createPgAdapter(env.DATABASE_URL, { max: env.DATABASE_POOL_MAX });
  return new PrismaClient({ adapter, log: [] });
}

/** Created on first use so `next build` never needs a database. */
export function getDb(): PrismaClient {
  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
}

export type Tx = Prisma.TransactionClient;

/** Interactive transaction with limits that suit short, locking work. */
export function inTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().$transaction(work, { maxWait: 10_000, timeout: 20_000 });
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
