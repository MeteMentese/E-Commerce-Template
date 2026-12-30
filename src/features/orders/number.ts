import { randomInt } from "node:crypto";

// No 0/O, 1/I/L: these are read aloud on the phone.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Human-friendly and not sequential, so it does not reveal order volume. */
export function createOrderNumber(now = new Date()): string {
  const date = now.toISOString().slice(2, 10).replaceAll("-", "");
  const suffix = Array.from({ length: 7 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${date}-${suffix}`;
}
