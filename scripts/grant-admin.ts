/**
 * Gives an existing account the administrator role, or takes it away.
 *
 *   npm run admin:grant -- person@example.com
 *   npm run admin:grant -- person@example.com --revoke
 *
 * This is the only way to create an administrator. It needs direct database
 * access, so nobody can reach it through the website. The person must have
 * signed up, confirmed their email address and logged in once.
 */
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { createPgAdapter } from "../src/lib/database/connection";

async function main() {
  const args = process.argv.slice(2);
  const revoke = args.includes("--revoke");
  const email = args
    .find((arg) => !arg.startsWith("--"))
    ?.trim()
    .toLowerCase();
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!email || !connectionString) {
    throw new Error("Usage: npm run admin:grant -- person@example.com [--revoke]");
  }
  const authProvider = process.env.AUTH_PROVIDER === "mock" ? "MOCK" : "SUPABASE";
  const prisma = new PrismaClient({ adapter: createPgAdapter(connectionString) });
  try {
    const users = await prisma.user.findMany({ where: { email, authProvider, deletedAt: null } });
    const [user] = users;
    if (!user)
      throw new Error(`No ${authProvider} account uses ${email}. Log in with it once first.`);
    if (users.length > 1) {
      throw new Error(`${users.length} accounts use ${email}. Resolve this in the database first.`);
    }
    const role = revoke ? "CUSTOMER" : "ADMIN";
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { role } }),
      prisma.auditLog.create({
        data: {
          action: revoke ? "admin.revoked" : "admin.granted",
          entityType: "user",
          entityId: user.id,
          metadata: { source: "cli" },
        },
      }),
    ]);
    const host = new URL(connectionString).hostname;
    console.log(`${email} is now ${role} in the database on ${host}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
