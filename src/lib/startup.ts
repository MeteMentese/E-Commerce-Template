import "server-only";
import { legalDocuments, type LegalDocument } from "@/config/legal";
import { siteConfigProblems } from "@/config/site";
import { readCaCertificate } from "@/lib/database/connection";
import { EnvError, getEnv } from "@/lib/env";
import { logger } from "@/lib/security/logger";

export function assertServerConfiguration() {
  try {
    const env = getEnv();
    const problems = siteConfigProblems();
    try {
      readCaCertificate(env.DATABASE_CA_CERT);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : "DATABASE_CA_CERT is invalid");
    }
    if (problems.length > 0) throw new EnvError(problems);

    if (env.APP_MODE === "production") {
      const documents: Record<string, LegalDocument> = legalDocuments;
      const placeholders = Object.keys(documents).filter((key) => documents[key]?.isPlaceholder);
      if (placeholders.length > 0) logger.warn("startup.placeholder_legal_texts", { placeholders });
    }
    if (env.ALLOW_MOCK_SERVICES === "true") {
      logger.warn("startup.mock_services_enabled", {
        payments: env.PAYMENT_PROVIDER,
        auth: env.AUTH_PROVIDER,
      });
    }
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    // Next.js would keep running and answer 500, so stop the process instead.
    console.error(`\n${error.message}\n\nSee .env.example and docs/configuration.md.\n`);
    process.exit(1);
  }
}
