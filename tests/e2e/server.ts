/**
 * Server for the browser tests: a throwaway database with demo data and
 * `next dev` in mock mode on port 3100. Mock services cannot run in a
 * production build, which is why this is the development server.
 */
import { spawn, spawnSync } from "node:child_process";
import { applyMigrationsForTests } from "../../scripts/apply-migrations";
import { startThrowawayDatabase } from "../setup/database";

const PORT = "3100";

async function main() {
  const database = await startThrowawayDatabase(54332);
  await applyMigrationsForTests(database.url);
  const env = {
    ...process.env,
    APP_MODE: "development",
    APP_URL: `http://localhost:${PORT}`,
    ALLOW_MOCK_SERVICES: "true",
    DATABASE_URL: database.url,
    DIRECT_URL: database.url,
    AUTH_PROVIDER: "mock",
    PAYMENT_PROVIDER: "mock",
    STORAGE_PROVIDER: "local",
    EMAIL_PROVIDER: "console",
    HASH_SECRET: "e2e-only-hash-secret-0123456789abcdef",
    CLIENT_IP_HEADER: "x-e2e-client-ip",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const seed = spawnSync(process.execPath, ["--import", "tsx", "prisma/seed.ts"], {
    stdio: "inherit",
    env,
  });
  if (seed.status !== 0) throw new Error("Seeding failed");

  const next = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "--hostname", "localhost", "--port", PORT],
    { stdio: "inherit", env },
  );
  const stop = async () => {
    next.kill();
    await database.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
  next.on("exit", () => void stop());
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
