import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Env } from "@/lib/env";
import type { StorageProvider } from "./index";
import { isSafeObjectKey } from "./validation";

const ROOT = path.join(process.cwd(), ".data", "storage");

function resolve(area: "public" | "private", key: string): string {
  if (!isSafeObjectKey(key)) throw new Error("Unsafe storage key");
  return path.join(ROOT, area, key);
}

async function write(file: string, bytes: Uint8Array) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
}

export async function readLocalFile(area: "public" | "private", key: string) {
  try {
    return new Uint8Array(await readFile(resolve(area, key)));
  } catch {
    return null;
  }
}

/** Development only (enforced by parseEnv). Files live in .data/storage. */
export function createLocalStorage(env: Env): StorageProvider {
  if (env.APP_MODE !== "development") throw new Error("Local storage is disabled");
  return {
    async savePublicImage(name, bytes) {
      await write(resolve("public", name), bytes);
      return `/api/media/${name}`;
    },
    async savePrivateFile(key, bytes) {
      await write(resolve("private", key), bytes);
    },
    async openPrivateFile(key) {
      const bytes = await readLocalFile("private", key);
      return bytes && { kind: "file", bytes };
    },
  };
}
