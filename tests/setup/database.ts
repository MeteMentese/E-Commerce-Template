import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";
import { applyMigrationsForTests } from "../../scripts/apply-migrations";
import { startLocalDatabase } from "../../scripts/local-db";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Starts a throwaway PostgreSQL server that disappears after the tests. */
export async function startThrowawayDatabase(port: number) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "commerce-test-"));
  // When run as root (containers), the server itself runs as another user.
  chmodSync(dir, 0o755);
  const { server, url } = await startLocalDatabase({
    port,
    dir: path.join(dir, "data"),
    database: "commerce_test",
    persistent: false,
  });
  return {
    url,
    stop: async () => {
      await server.stop();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/**
 * Integration tests run on a real PostgreSQL, because row locks, constraints
 * and concurrency are exactly what they check. Set TEST_DATABASE_URL to use
 * your own EMPTY local database instead: its public schema is erased.
 */
export default async function setup(project: TestProject) {
  const external = process.env.TEST_DATABASE_URL;
  const database = external
    ? { url: external, stop: async () => {} }
    : await startThrowawayDatabase(54331);
  await applyMigrationsForTests(database.url);
  project.provide("databaseUrl", database.url);
  return database.stop;
}
