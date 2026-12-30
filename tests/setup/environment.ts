import { inject } from "vitest";

Object.assign(process.env, {
  APP_MODE: "development",
  APP_URL: "http://localhost:3000",
  ALLOW_MOCK_SERVICES: "true",
  DATABASE_URL: inject("databaseUrl"),
  DATABASE_POOL_MAX: "12",
  AUTH_PROVIDER: "mock",
  PAYMENT_PROVIDER: "mock",
  STORAGE_PROVIDER: "local",
  EMAIL_PROVIDER: "console",
  HASH_SECRET: "test-only-hash-secret-0123456789abcdef",
});
