/** First-time setup for local development: npm run setup */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";
import { isPortOpen, LOCAL_DB, localDatabaseUrl, startLocalDatabase } from "./local-db";

function prisma(...args: string[]) {
  // Run through Node directly: `npx` needs a shell on Windows.
  const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], {
    stdio: "inherit",
  });
  if (result.status !== 0) throw new Error(`prisma ${args.join(" ")} failed`);
}

async function main() {
  if (existsSync(".env")) {
    console.log("Keeping the existing .env file.");
  } else {
    copyFileSync(".env.example", ".env");
    const secret = randomBytes(32).toString("hex");
    writeFileSync(
      ".env",
      readFileSync(".env", "utf8").replace(/^HASH_SECRET=\s*$/m, `HASH_SECRET=${secret}`),
    );
    console.log("Created .env with development settings.");
  }

  const env = parse(readFileSync(".env"));
  if (env.DATABASE_URL !== localDatabaseUrl()) {
    console.log(
      "DATABASE_URL points to another database, so nothing was started or changed.\n" +
        "Run `npm run db:deploy` and, if you want demo data, `npm run db:seed` yourself.",
    );
    return;
  }

  const running = await isPortOpen(LOCAL_DB.port);
  if (!running) console.log("Starting the local database…");
  const local = running ? null : await startLocalDatabase();
  try {
    prisma("migrate", "deploy");
    prisma("db", "seed");
  } finally {
    await local?.server.stop();
  }
  console.log("\nReady. Start the shop with:  npm run dev:local\n");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
