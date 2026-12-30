import { randomBytes } from "node:crypto";
import { hmacSha256Hex } from "@/lib/security/hash";
import { PaymentProviderError } from "../types";

/**
 * Minimal client for iyzico's documented HTTP API. The official `iyzipay`
 * package is not used because it loads its resources dynamically from disk
 * (which breaks bundled deployments) and has no request timeout. The
 * IYZWSv2 signature below is covered by a test vector produced with that SDK.
 */
export type IyzicoConfig = {
  apiKey: string;
  secretKey: string;
  baseUrl: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
};

export type IyzicoResponse = Record<string, unknown> & {
  status?: string;
  errorCode?: string;
};

export function createAuthorizationHeader(
  config: Pick<IyzicoConfig, "apiKey" | "secretKey">,
  path: string,
  body: string,
  randomKey: string,
): string {
  const signature = hmacSha256Hex(config.secretKey, randomKey + path + body);
  const credentials = [
    `apiKey:${config.apiKey}`,
    `randomKey:${randomKey}`,
    `signature:${signature}`,
  ].join("&");
  return `IYZWSv2 ${Buffer.from(credentials, "utf8").toString("base64")}`;
}

export async function iyzicoRequest(
  config: IyzicoConfig,
  path: string,
  payload: Record<string, unknown>,
): Promise<IyzicoResponse> {
  const body = JSON.stringify(payload);
  const randomKey = `${Date.now()}${randomBytes(8).toString("hex")}`;

  let response: Response;
  try {
    response = await (config.fetch ?? fetch)(new URL(path, config.baseUrl), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: createAuthorizationHeader(config, path, body, randomKey),
        "x-iyzi-rnd": randomKey,
      },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(config.timeoutMs ?? 20_000),
    });
  } catch {
    // Timeouts and dropped connections: the request may have been processed.
    throw new PaymentProviderError("NETWORK", true);
  }

  if (response.status >= 500) throw new PaymentProviderError(`HTTP_${response.status}`, true);

  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object" && !Array.isArray(data)) return data as IyzicoResponse;
  } catch {
    // Falls through to the error below.
  }
  throw new PaymentProviderError("INVALID_RESPONSE", true);
}

/** Accepts only short codes, so provider free text never reaches our records. */
export function safeCode(value: unknown, fallback: string): string {
  const text = typeof value === "number" ? String(value) : value;
  return typeof text === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(text) ? text : fallback;
}
