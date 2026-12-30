import { X509Certificate } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";

const PEM_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g;

/** Settings in a connection URL that would override the certificate check. */
const SSL_PARAMS = ["sslmode", "ssl", "sslrootcert", "sslcert", "sslkey", "uselibpqcompat"];

/**
 * Reads DATABASE_CA_CERT: real line breaks or `\n`, one or more certificates.
 * Node ignores text that is not a certificate and then reports "self-signed
 * certificate in certificate chain", so a damaged value is refused here instead.
 */
export function readCaCertificate(value: string | undefined): string | undefined {
  const text = value?.replaceAll("\\r", "").replaceAll("\\n", "\n").trim();
  if (!text) return undefined;
  const blocks = text.match(PEM_BLOCK) ?? [];
  try {
    if (blocks.length === 0) throw new Error("no certificate found");
    for (const block of blocks) new X509Certificate(block);
  } catch {
    throw new Error(
      "DATABASE_CA_CERT is not a complete certificate. It must start with " +
        "-----BEGIN CERTIFICATE----- and end with -----END CERTIFICATE-----. " +
        "In .env write it on one line in double quotes; see docs/supabase-setup.md, step 2.",
    );
  }
  return blocks.join("\n");
}

/**
 * Connection settings shared by the app and the command line scripts.
 *
 * node-postgres does not encrypt unless told to. With DATABASE_CA_CERT set, the
 * connection is encrypted and the server's certificate is verified against that
 * authority; SSL settings in the URL are dropped because they would override this.
 */
export function createPgAdapter(connectionString: string, options?: { max?: number }) {
  const ca = readCaCertificate(process.env.DATABASE_CA_CERT);
  const pool = { max: options?.max ?? 2, connectionTimeoutMillis: 10_000 };
  if (!ca) return new PrismaPg({ connectionString, ...pool });
  const url = new URL(connectionString);
  for (const name of SSL_PARAMS) url.searchParams.delete(name);
  return new PrismaPg({
    connectionString: url.toString(),
    ssl: { ca, rejectUnauthorized: true },
    ...pool,
  });
}
