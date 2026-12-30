import { getEnv } from "@/lib/env";
import { readLocalFile } from "@/lib/storage/local";
import { detectImageType } from "@/lib/storage/validation";

/** Serves uploaded images in local development. Production uses Supabase Storage. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  if (getEnv().STORAGE_PROVIDER !== "local") return new Response(null, { status: 404 });
  const bytes = await readLocalFile("public", (await params).name);
  const type = bytes && detectImageType(bytes);
  if (!bytes || !type) return new Response(null, { status: 404 });
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": type.contentType, "X-Content-Type-Options": "nosniff" },
  });
}
