import "server-only";
import { getEnv } from "@/lib/env";
import { createLocalStorage } from "./local";
import { createSupabaseStorage } from "./supabase";

export type PrivateDownload =
  { kind: "redirect"; url: string } | { kind: "file"; bytes: Uint8Array };

export interface StorageProvider {
  /** Stores a public product image and returns the URL to save. */
  savePublicImage(name: string, bytes: Uint8Array, contentType: string): Promise<string>;
  /** Stores a protected file. It has no public URL. */
  savePrivateFile(key: string, bytes: Uint8Array): Promise<void>;
  /** Call only after checking the customer's entitlement. */
  openPrivateFile(
    key: string,
    options: { fileName: string; expiresInSeconds: number },
  ): Promise<PrivateDownload | null>;
}

export function getStorage(): StorageProvider {
  const env = getEnv();
  return env.STORAGE_PROVIDER === "local" ? createLocalStorage(env) : createSupabaseStorage(env);
}
