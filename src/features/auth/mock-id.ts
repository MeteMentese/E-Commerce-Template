import { createHash } from "node:crypto";

/** The same email always gives the same development identity. */
export function mockAuthId(email: string): string {
  const hex = createHash("sha256").update(`mock-auth:${email.toLowerCase()}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
