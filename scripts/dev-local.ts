/** Starts the local database and `next dev` together: npm run dev:local */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { isPortOpen, LOCAL_DB, startLocalDatabase } from "./local-db";

async function main() {
  if (!existsSync(".env")) {
    console.error("No .env file yet. Run `npm run setup` first.");
    process.exit(1);
  }
  const local = (await isPortOpen(LOCAL_DB.port)) ? null : await startLocalDatabase();
  console.log(`Local PostgreSQL is running on port ${LOCAL_DB.port}.`);

  // Localhost only: demo logins have no password and must not be on the network.
  const next = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "--hostname", "localhost"],
    { stdio: "inherit" },
  );
  let stopping = false;
  const stop = async (code: number) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    if (next.exitCode === null && next.signalCode === null) {
      next.kill("SIGINT");
      await once(next, "exit");
    }
    await local?.server.stop();
  };
  next.on("exit", (code) => void stop(code ?? 0));
  process.on("SIGINT", () => void stop(0));
  process.on("SIGTERM", () => void stop(0));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
