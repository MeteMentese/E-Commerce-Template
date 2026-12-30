import { z } from "zod";

/**
 * Environment validation. The server refuses to start when something is
 * missing or unsafe (see src/instrumentation.ts). Rules worth knowing:
 *
 *  - Providers are always chosen explicitly. A missing credential is an error;
 *    it never falls back to a mock.
 *  - Mock payment and mock authentication require APP_MODE=development,
 *    ALLOW_MOCK_SERVICES=true, a loopback APP_URL and a loopback database, and
 *    are refused whenever NODE_ENV is "production".
 */

const optional = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .optional();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_MODE: z.enum(["development", "production"]),
  APP_URL: z.url(),
  ALLOW_MOCK_SERVICES: z.enum(["true", "false"]).default("false"),

  DATABASE_URL: z.string().min(1),
  DATABASE_CA_CERT: optional,
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),

  AUTH_PROVIDER: z.enum(["supabase", "mock"]),
  NEXT_PUBLIC_SUPABASE_URL: optional,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional,
  SUPABASE_SECRET_KEY: optional,

  PAYMENT_PROVIDER: z.enum(["iyzico", "mock"]),
  IYZICO_API_KEY: optional,
  IYZICO_SECRET_KEY: optional,
  IYZICO_BASE_URL: optional,
  IYZICO_DEFAULT_IDENTITY_NUMBER: optional,

  STORAGE_PROVIDER: z.enum(["supabase", "local"]),
  SUPABASE_PUBLIC_BUCKET: z.string().default("product-images"),
  SUPABASE_PRIVATE_BUCKET: z.string().default("digital-products"),

  EMAIL_PROVIDER: z.enum(["resend", "console"]),
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,

  HASH_SECRET: z.string().min(32),
  CRON_SECRET: optional,
  CLIENT_IP_HEADER: z.string().default("x-forwarded-for"),
  VERCEL_ENV: optional,
});

export type Env = z.infer<typeof schema>;

export class EnvError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "EnvError";
  }
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const IYZICO_HOSTS = {
  sandbox: "sandbox-api.iyzipay.com",
  live: "api.iyzipay.com",
};

function hostOf(value: string): string | null {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

function isLoopback(value: string): boolean {
  const host = hostOf(value);
  return host !== null && LOOPBACK.has(host);
}

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new EnvError(
      parsed.error.issues.map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`),
    );
  }

  const env = parsed.data;
  const problems: string[] = [];
  const need = (name: keyof Env, why: string) => {
    if (!env[name]) problems.push(`${name} is required ${why}`);
  };

  const isProduction =
    env.APP_MODE === "production" ||
    env.NODE_ENV === "production" ||
    env.VERCEL_ENV === "production";

  // --- Mock services -------------------------------------------------------
  const mocks = [
    env.PAYMENT_PROVIDER === "mock" && "PAYMENT_PROVIDER=mock",
    env.AUTH_PROVIDER === "mock" && "AUTH_PROVIDER=mock",
  ].filter((value): value is string => Boolean(value));

  for (const mock of mocks) {
    if (isProduction) problems.push(`${mock} is not allowed in production`);
    if (env.ALLOW_MOCK_SERVICES !== "true") {
      problems.push(`${mock} requires ALLOW_MOCK_SERVICES=true`);
    }
    if (!isLoopback(env.APP_URL)) problems.push(`${mock} requires APP_URL to be localhost`);
    if (!isLoopback(env.DATABASE_URL)) {
      problems.push(`${mock} requires a local database so it can never touch real data`);
    }
  }

  // --- Development-only adapters -------------------------------------------
  if (isProduction) {
    if (env.APP_MODE !== "production") {
      problems.push("APP_MODE must be production when NODE_ENV is production");
    }
    if (env.ALLOW_MOCK_SERVICES === "true") {
      problems.push("ALLOW_MOCK_SERVICES must not be true in production");
    }
    if (env.EMAIL_PROVIDER === "console") {
      problems.push("EMAIL_PROVIDER=console is for development only");
    }
    if (env.STORAGE_PROVIDER === "local") {
      problems.push("STORAGE_PROVIDER=local is for development only");
    }
    if (!env.APP_URL.startsWith("https://") && !isLoopback(env.APP_URL)) {
      problems.push("APP_URL must use https in production");
    }
    if (
      !isLoopback(env.DATABASE_URL) &&
      !env.DATABASE_CA_CERT &&
      !/[?&]sslmode=(require|verify-ca|verify-full)\b/.test(env.DATABASE_URL)
    ) {
      problems.push("DATABASE_CA_CERT (or sslmode in DATABASE_URL) is required: use TLS");
    }
    need("CRON_SECRET", "in production (payment reconciliation)");
  }

  // --- Real integrations ---------------------------------------------------
  if (env.AUTH_PROVIDER === "supabase") {
    need("NEXT_PUBLIC_SUPABASE_URL", "when AUTH_PROVIDER=supabase");
    need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "when AUTH_PROVIDER=supabase");
    need("SUPABASE_SECRET_KEY", "when AUTH_PROVIDER=supabase (account deletion)");
  }
  if (env.STORAGE_PROVIDER === "supabase") {
    need("NEXT_PUBLIC_SUPABASE_URL", "when STORAGE_PROVIDER=supabase");
    need("SUPABASE_SECRET_KEY", "when STORAGE_PROVIDER=supabase");
  }
  if (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_secret_")) {
    problems.push(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contains a secret key. Rotate that key now",
    );
  }
  if (env.PAYMENT_PROVIDER === "iyzico") {
    need("IYZICO_API_KEY", "when PAYMENT_PROVIDER=iyzico");
    need("IYZICO_SECRET_KEY", "when PAYMENT_PROVIDER=iyzico");
    need("IYZICO_BASE_URL", "when PAYMENT_PROVIDER=iyzico");
    if (env.IYZICO_BASE_URL) {
      const host = hostOf(env.IYZICO_BASE_URL);
      const known = host === IYZICO_HOSTS.sandbox || host === IYZICO_HOSTS.live;
      if (!known || !env.IYZICO_BASE_URL.startsWith("https://")) {
        problems.push(
          `IYZICO_BASE_URL must be https://${IYZICO_HOSTS.sandbox} or https://${IYZICO_HOSTS.live}`,
        );
      }
      if (host === IYZICO_HOSTS.live && env.APP_MODE !== "production") {
        problems.push("The live iyzico API requires APP_MODE=production");
      }
    }
    if (
      env.IYZICO_DEFAULT_IDENTITY_NUMBER &&
      !/^\d{11}$/.test(env.IYZICO_DEFAULT_IDENTITY_NUMBER)
    ) {
      problems.push("IYZICO_DEFAULT_IDENTITY_NUMBER must have 11 digits");
    }
  }
  if (env.EMAIL_PROVIDER === "resend") {
    need("RESEND_API_KEY", "when EMAIL_PROVIDER=resend");
    need("EMAIL_FROM", "when EMAIL_PROVIDER=resend");
  }

  if (problems.length > 0) throw new EnvError([...new Set(problems)]);
  return env;
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Tests only. */
export function resetEnvCache() {
  cached = undefined;
}

/** True for anything that is not a live shop: shown as a banner to visitors. */
export function getDemoState(env: Env = getEnv()) {
  return {
    mockPayments: env.PAYMENT_PROVIDER === "mock",
    mockAuth: env.AUTH_PROVIDER === "mock",
    sandboxPayments:
      env.PAYMENT_PROVIDER === "iyzico" &&
      hostOf(env.IYZICO_BASE_URL ?? "") === IYZICO_HOSTS.sandbox,
  };
}
