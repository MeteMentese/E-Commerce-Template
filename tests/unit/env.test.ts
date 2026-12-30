import { describe, expect, it } from "vitest";
import { siteConfig, siteConfigProblems } from "@/config/site";
import { EnvError, parseEnv } from "@/lib/env";

const development = {
  NODE_ENV: "development",
  APP_MODE: "development",
  APP_URL: "http://localhost:3000",
  ALLOW_MOCK_SERVICES: "true",
  DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54329/commerce",
  AUTH_PROVIDER: "mock",
  PAYMENT_PROVIDER: "mock",
  STORAGE_PROVIDER: "local",
  EMAIL_PROVIDER: "console",
  HASH_SECRET: "x".repeat(32),
};
const production = {
  NODE_ENV: "production",
  APP_MODE: "production",
  APP_URL: "https://shop.example.com",
  DATABASE_URL: "postgresql://user:pw@db.example.com:6543/postgres",
  DATABASE_CA_CERT: "-----BEGIN CERTIFICATE-----",
  AUTH_PROVIDER: "supabase",
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  PAYMENT_PROVIDER: "iyzico",
  IYZICO_API_KEY: "key",
  IYZICO_SECRET_KEY: "secret",
  IYZICO_BASE_URL: "https://api.iyzipay.com",
  STORAGE_PROVIDER: "supabase",
  EMAIL_PROVIDER: "resend",
  RESEND_API_KEY: "re_x",
  EMAIL_FROM: "Shop <shop@example.com>",
  HASH_SECRET: "x".repeat(32),
  CRON_SECRET: "cron",
};

function problems(raw: Record<string, string | undefined>): string {
  try {
    parseEnv(raw);
    return "";
  } catch (error) {
    if (error instanceof EnvError) return error.problems.join("\n");
    throw error;
  }
}

describe("environment validation", () => {
  it("accepts a complete development and production configuration", () => {
    expect(problems(development)).toBe("");
    expect(problems(production)).toBe("");
  });

  it.each([
    ["payment", { PAYMENT_PROVIDER: "mock" }, "PAYMENT_PROVIDER=mock is not allowed in production"],
    ["auth", { AUTH_PROVIDER: "mock" }, "AUTH_PROVIDER=mock is not allowed in production"],
    ["email", { EMAIL_PROVIDER: "console" }, "EMAIL_PROVIDER=console is for development only"],
    ["storage", { STORAGE_PROVIDER: "local" }, "STORAGE_PROVIDER=local is for development only"],
  ])("rejects the mock %s provider in production", (_, change, message) => {
    expect(problems({ ...production, ...change })).toContain(message);
    expect(problems({ ...production, ...change, ALLOW_MOCK_SERVICES: "true" })).toContain(message);
  });

  it("rejects mocks in a production build even when APP_MODE says development", () => {
    expect(problems({ ...development, NODE_ENV: "production" })).toContain(
      "not allowed in production",
    );
    expect(problems({ ...development, VERCEL_ENV: "production" })).toContain(
      "not allowed in production",
    );
  });

  it("requires the explicit switch, a local URL and a local database for mocks", () => {
    expect(problems({ ...development, ALLOW_MOCK_SERVICES: "false" })).toContain(
      "requires ALLOW_MOCK_SERVICES=true",
    );
    expect(problems({ ...development, APP_URL: "https://preview.example.com" })).toContain(
      "requires APP_URL to be localhost",
    );
    expect(problems({ ...development, DATABASE_URL: production.DATABASE_URL })).toContain(
      "requires a local database",
    );
  });

  it("never falls back to a mock when a provider or credential is missing", () => {
    expect(problems({ ...production, PAYMENT_PROVIDER: undefined })).toContain("PAYMENT_PROVIDER");
    expect(problems({ ...production, AUTH_PROVIDER: undefined })).toContain("AUTH_PROVIDER");
    expect(problems({ ...production, IYZICO_SECRET_KEY: "" })).toContain(
      "IYZICO_SECRET_KEY is required",
    );
    expect(problems({ ...development, PAYMENT_PROVIDER: "iyzico" })).toContain(
      "IYZICO_API_KEY is required",
    );
  });

  it("guards payment and key mix-ups", () => {
    expect(problems({ ...production, IYZICO_BASE_URL: "https://evil.example.com" })).toContain(
      "IYZICO_BASE_URL must be",
    );
    expect(
      problems({
        ...development,
        PAYMENT_PROVIDER: "iyzico",
        IYZICO_API_KEY: "k",
        IYZICO_SECRET_KEY: "s",
        IYZICO_BASE_URL: "https://api.iyzipay.com",
      }),
    ).toContain("live iyzico API requires APP_MODE=production");
    expect(
      problems({ ...production, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_oops" }),
    ).toContain("contains a secret key");
    expect(problems({ ...production, APP_URL: "http://shop.example.com" })).toContain("https");
  });

  it("requires an encrypted database connection in production", () => {
    expect(problems({ ...production, DATABASE_CA_CERT: "" })).toContain("use TLS");
    expect(
      problems({
        ...production,
        DATABASE_CA_CERT: "",
        DATABASE_URL: `${production.DATABASE_URL}?sslmode=verify-full`,
      }),
    ).toBe("");
  });

  it("does not print secret values", () => {
    expect(problems({ ...production, HASH_SECRET: "short-secret-value" })).not.toContain(
      "short-secret-value",
    );
  });
});

describe("site configuration", () => {
  it("refuses switches that are not implemented", () => {
    expect(siteConfigProblems()).toEqual([]);
    expect(
      siteConfigProblems({
        ...siteConfig,
        features: { ...siteConfig.features, guestCheckout: true },
      }),
    ).toHaveLength(1);
  });
});
