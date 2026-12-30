import "server-only";
import type { Env } from "@/lib/env";
import { logger } from "@/lib/security/logger";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { StorageProvider } from "./index";

export function createSupabaseStorage(env: Env): StorageProvider {
  const { storage } = createSupabaseAdminClient();
  return {
    async savePublicImage(name, bytes, contentType) {
      const bucket = storage.from(env.SUPABASE_PUBLIC_BUCKET);
      const { error } = await bucket.upload(name, bytes, {
        contentType,
        cacheControl: "31536000",
        upsert: false,
      });
      if (error) throw new Error("Image upload failed");
      return bucket.getPublicUrl(name).data.publicUrl;
    },
    async savePrivateFile(key, bytes) {
      const { error } = await storage
        .from(env.SUPABASE_PRIVATE_BUCKET)
        .upload(key, bytes, { contentType: "application/octet-stream", upsert: false });
      if (error) throw new Error("File upload failed");
    },
    async openPrivateFile(key, { fileName, expiresInSeconds }) {
      const { data, error } = await storage
        .from(env.SUPABASE_PRIVATE_BUCKET)
        .createSignedUrl(key, expiresInSeconds, { download: fileName });
      if (error) {
        logger.error("storage.signed_url_failed", { error });
        return null;
      }
      return { kind: "redirect", url: data.signedUrl };
    },
  };
}
