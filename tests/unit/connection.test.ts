import { rootCertificates } from "node:tls";
import { describe, expect, it } from "vitest";
import { readCaCertificate } from "@/lib/database/connection";

const pem = rootCertificates[0]!.trim();

describe("readCaCertificate", () => {
  it.each([
    ["real line breaks", pem],
    ["escaped line breaks", pem.replaceAll("\n", "\\n")],
    ["escaped Windows line breaks", pem.replaceAll("\n", "\\r\\n")],
    ["a trailing line break", `${pem}\n`],
    ["quotes kept by a hosting panel", `"${pem.replaceAll("\n", "\\n")}"`],
  ])("accepts %s", (_name, value) => {
    expect(readCaCertificate(value)).toBe(pem);
  });

  it("keeps every certificate of a bundle", () => {
    const other = rootCertificates[1]!.trim();
    expect(readCaCertificate(`${pem}\n${other}`)).toBe(`${pem}\n${other}`);
  });

  it("treats an empty value as not set", () => {
    expect(readCaCertificate(undefined)).toBeUndefined();
    expect(readCaCertificate("  ")).toBeUndefined();
  });

  // Node would ignore these silently and fail later with a misleading error.
  it.each([
    ["only the first line", "-----BEGIN CERTIFICATE-----"],
    ["a file path", "C:\\Users\\me\\prod-ca-2021.crt"],
    ["a cut-off certificate", pem.slice(0, pem.length - 200)],
    ["damaged content", pem.replace(/\n[^\n]{20}/, "\n")],
  ])("refuses %s", (_name, value) => {
    expect(() => readCaCertificate(value)).toThrow("DATABASE_CA_CERT");
  });
});
