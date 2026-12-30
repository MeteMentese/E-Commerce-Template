import "server-only";
import { headers } from "next/headers";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/utils/errors";
import { hmacSha256Hex } from "./hash";

/**
 * Client address for rate limiting and fraud checks. The header must be set by
 * infrastructure you trust (Vercel overwrites x-forwarded-for). Behind another
 * proxy, set CLIENT_IP_HEADER to the header that proxy controls.
 */
export function clientIpFrom(source: Headers): string {
  const raw = source.get(getEnv().CLIENT_IP_HEADER) ?? "";
  const candidate = raw.split(",")[0]?.trim() ?? "";
  return /^[0-9a-fA-F.:]{3,45}$/.test(candidate) ? candidate : "127.0.0.1";
}

export async function getClientIp(): Promise<string> {
  return clientIpFrom(await headers());
}

export async function getClientIpHash(): Promise<string> {
  return hmacSha256Hex(getEnv().HASH_SECRET, await getClientIp()).slice(0, 32);
}

/** CSRF check for cookie-authenticated route handlers. Server Actions have their own. */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin === null || origin !== new URL(getEnv().APP_URL).origin) {
    throw new AppError("FORBIDDEN");
  }
}

/** Reads a body without buffering more than `maxBytes`. */
export async function readLimitedBody(request: Request, maxBytes: number): Promise<string> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    throw new AppError("INVALID_INPUT");
  }
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new AppError("INVALID_INPUT");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
