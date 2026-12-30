import { getDb } from "@/lib/database/client";
import { jsonResponse } from "@/lib/utils/http";

export async function GET() {
  try {
    await getDb().$queryRaw`SELECT 1`;
    return jsonResponse({ ok: true });
  } catch {
    return jsonResponse({ ok: false }, 503);
  }
}
