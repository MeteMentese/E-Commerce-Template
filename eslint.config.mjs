import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  prettier,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "no-console": "error",
      eqeqeq: ["error", "always"],
      // Sanitise and review first; see docs/security.md.
      "react/no-danger": "error",
      // Logging in and out reloads on purpose: it drops the old session's state.
      "@next/next/no-location-assign-relative-destination": "off",
    },
  },
  {
    // Client components must not import server code. `server-only` enforces the
    // rest at build time.
    files: ["src/components/**", "src/hooks/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@/lib/env", message: "Read configuration in a server component." },
            { name: "@/lib/database/client", message: "Query through src/features." },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/lib/security/logger.ts",
      "src/lib/startup.ts",
      "src/lib/email/providers.ts",
      "scripts/**",
      "prisma/**",
      "tests/e2e/server.ts",
    ],
    rules: { "no-console": "off" },
  },
  {
    // Server component, needs the demo state for its banner.
    files: ["src/components/layout/demo-banner.tsx"],
    rules: { "no-restricted-imports": "off" },
  },
  globalIgnores([
    ".next/**",
    ".data/**",
    "src/generated/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
