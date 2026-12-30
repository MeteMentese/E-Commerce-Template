import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * Runs prisma/migrations/*.sql on an EMPTY, throwaway database. Used by the
 * automated tests only, so they need neither the Prisma CLI engine nor a shadow
 * database. Real databases are always migrated with `prisma migrate deploy`.
 */
export async function applyMigrationsForTests(url: string) {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname)) {
    throw new Error("Test databases are erased, so they must be on localhost");
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    // Stand-ins for Supabase's API roles, so the access rules can be tested.
    for (const role of ["anon", "authenticated"]) {
      const found = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role]);
      if (found.rowCount === 0) await client.query(`CREATE ROLE ${role} NOLOGIN`);
      await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
      await client.query(
        `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO ${role}`,
      );
    }
    const root = path.resolve("prisma/migrations");
    const names = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const name of names) {
      await client.query(readFileSync(path.join(root, name, "migration.sql"), "utf8"));
    }
  } finally {
    await client.end();
  }
}
