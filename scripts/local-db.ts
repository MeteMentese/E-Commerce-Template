/**
 * Self-contained local PostgreSQL for development. No Docker, no installer.
 *
 *   npm run db:start   keeps the database running until Ctrl+C
 *   npm run dev:local  starts the database and `next dev` together
 *
 * Data lives in .data/postgres and is ignored by Git. The server listens on the
 * loopback interface only and uses a well-known password, so never expose it.
 */
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

export const LOCAL_DB = {
  host: "127.0.0.1",
  user: "postgres",
  password: "postgres",
  database: "commerce",
  port: 54329,
} as const;

export function localDatabaseUrl(
  port: number = LOCAL_DB.port,
  database: string = LOCAL_DB.database,
) {
  return `postgresql://${LOCAL_DB.user}:${LOCAL_DB.password}@${LOCAL_DB.host}:${port}/${database}`;
}

export function isPortOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: LOCAL_DB.host, port });
    socket.setTimeout(1000);
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => (socket.destroy(), resolve(false)));
  });
}

export async function startLocalDatabase(options?: {
  port?: number;
  dir?: string;
  database?: string;
  persistent?: boolean;
}) {
  const port = options?.port ?? LOCAL_DB.port;
  const database = options?.database ?? LOCAL_DB.database;
  const databaseDir = path.resolve(options?.dir ?? ".data/postgres");

  const server = new EmbeddedPostgres({
    databaseDir,
    port,
    user: LOCAL_DB.user,
    password: LOCAL_DB.password,
    persistent: options?.persistent ?? true,
    createPostgresUser: process.platform === "linux" && process.getuid?.() === 0,
    autoRehydrateSymlinks: true,
    // The operating system locale is deliberately not used: Windows locale names
    // such as "Turkish_Türkiye.1254" contain non-ASCII characters and make
    // initdb fail. The built-in C.UTF-8 locale behaves the same everywhere.
    initdbFlags: [
      "--encoding=UTF8",
      "--locale=C",
      "--locale-provider=builtin",
      "--builtin-locale=C.UTF-8",
    ],
    postgresFlags: ["-c", `listen_addresses=${LOCAL_DB.host}`],
    onLog: () => {},
    onError: (message) => {
      if (message instanceof Error) console.error(message.message);
    },
  });

  if (!existsSync(path.join(databaseDir, "PG_VERSION"))) await server.initialise();
  await server.start();

  const client = server.getPgClient("postgres", LOCAL_DB.host);
  await client.connect();
  const found = await client.query("select 1 from pg_database where datname = $1", [database]);
  await client.end();
  if (found.rowCount === 0) await server.createDatabase(database);

  return { server, url: localDatabaseUrl(port, database) };
}

async function main() {
  if (await isPortOpen(LOCAL_DB.port)) {
    console.log(`Port ${LOCAL_DB.port} is already in use. The local database is probably running.`);
    return;
  }
  const { server, url } = await startLocalDatabase();
  console.log(`Local PostgreSQL is ready: ${url}\nPress Ctrl+C to stop.`);
  const stop = async () => {
    clearInterval(keepAlive);
    await server.stop();
  };
  const keepAlive = setInterval(() => {}, 60_000);
  process.once("SIGINT", () => void stop());
  process.once("SIGTERM", () => void stop());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
