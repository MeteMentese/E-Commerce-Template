/**
 * Tests the database settings in .env: npm run db:check
 *
 * Prints host, port and certificate name, never a password or key, so the
 * output is safe to share.
 */
import { X509Certificate } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client";
import { createPgAdapter, readCaCertificate } from "../src/lib/database/connection";

function explain(message: string): string {
  if (/self-signed|unable to (verify|get)/i.test(message)) {
    return process.env.DATABASE_CA_CERT
      ? "The certificate in DATABASE_CA_CERT does not belong to this server."
      : "DATABASE_CA_CERT is empty. Supabase needs its certificate here.";
  }
  if (/password authentication|SASL|authentication failed/i.test(message)) {
    return "The database password in this address is wrong.";
  }
  if (/tenant|user not found/i.test(message)) {
    return "The user name in this address is wrong. Copy the whole address again.";
  }
  if (/ENOTFOUND|getaddrinfo/i.test(message)) return "The host name in this address is wrong.";
  if (/ECONNREFUSED|ETIMEDOUT|timeout/i.test(message)) return "The server did not answer.";
  if (/does not exist/i.test(message)) return "Connected, but the tables are missing.";
  return "The connection failed.";
}

async function checkAddress(name: "DATABASE_URL" | "DIRECT_URL"): Promise<boolean> {
  const value = process.env[name];
  if (!value) {
    console.log(`✗ ${name}: empty`);
    return false;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    console.log(`✗ ${name}: not a valid address. Special characters in the password?`);
    return false;
  }
  const where = `${url.hostname}:${url.port || "5432"}`;
  if (/^\[|YOUR-PASSWORD|^%5B/i.test(url.password)) {
    console.log(`✗ ${name} (${where}): [YOUR-PASSWORD] and its brackets are still in the address`);
    return false;
  }
  const prisma = new PrismaClient({ adapter: createPgAdapter(value), log: [] });
  try {
    const products = await prisma.product.count();
    console.log(`✓ ${name} (${where}): connected, ${products} products`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const code = error instanceof Error && "code" in error ? ` [${String(error.code)}]` : "";
    console.log(`✗ ${name} (${where}): ${explain(message)}${code}`);
    return false;
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  if (!existsSync(".env")) throw new Error("No .env file yet. Run `npm run setup` first.");
  const text = readFileSync(".env", "utf8");
  for (const name of ["DATABASE_URL", "DIRECT_URL", "DATABASE_CA_CERT"]) {
    const count = text.match(new RegExp(`^\\s*${name}\\s*=`, "gm"))?.length ?? 0;
    if (count > 1) console.log(`! ${name} is in .env ${count} times. Only the last one counts.`);
    const fromFile = parse(text)[name];
    if (process.env[name] === undefined) process.env[name] = fromFile;
    else if (process.env[name] !== fromFile) {
      console.log(`! ${name} is also set in this terminal, which hides the value in .env.`);
    }
  }

  const ca = readCaCertificate(process.env.DATABASE_CA_CERT);
  if (ca) {
    const { subject, validTo } = new X509Certificate(ca);
    console.log(`✓ DATABASE_CA_CERT: ${subject.split("\n").at(-1)}, valid to ${validTo}`);
  } else {
    console.log("- DATABASE_CA_CERT: empty (fine for the local database only)");
  }

  const results = [await checkAddress("DATABASE_URL"), await checkAddress("DIRECT_URL")];
  if (results.includes(false)) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
