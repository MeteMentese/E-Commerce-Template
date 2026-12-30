/**
 * Exact money helpers. Amounts are integer minor units; no function here
 * performs floating-point arithmetic on a monetary value.
 */

const MINOR_DIGITS = 2;

export function assertMinor(value: number): number {
  if (!Number.isSafeInteger(value)) throw new RangeError("Amount must be a safe integer");
  return value;
}

/** 123450 -> "1234.50" */
export function minorToDecimal(minor: number): string {
  assertMinor(minor);
  const sign = minor < 0 ? "-" : "";
  const digits = Math.abs(minor)
    .toString()
    .padStart(MINOR_DIGITS + 1, "0");
  return `${sign}${digits.slice(0, -MINOR_DIGITS)}.${digits.slice(-MINOR_DIGITS)}`;
}

/** "1234.5" or 1234.5 -> 123450. Returns null when the value is not exact. */
export function decimalToMinor(value: string | number): number | null {
  const match = /^(-?)(\d{1,13})(?:\.(\d+))?$/.exec(String(value).trim());
  if (!match) return null;
  const [, sign, whole = "0", fraction = ""] = match;
  if (/[1-9]/.test(fraction.slice(MINOR_DIGITS))) return null;
  const minor = Number(whole + fraction.slice(0, MINOR_DIGITS).padEnd(MINOR_DIGITS, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return sign ? -minor : minor;
}

/** Parses what a person types: "1.234,50", "1234,5", "1234.50", "1.234". */
export function parseMoneyInput(input: string): number | null {
  const text = input.replace(/[\s₺]/g, "");
  if (!/^\d[\d.,]*$/.test(text)) return null;
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  const last = Math.max(lastComma, lastDot);
  if (last === -1) return decimalToMinor(text);

  const separator = text.charAt(last);
  const tail = text.slice(last + 1);
  const mixed = lastComma !== -1 && lastDot !== -1;
  const repeated = text.split(separator).length > 2;
  const isDecimal = mixed ? !repeated : !repeated && tail.length <= MINOR_DIGITS;
  if (isDecimal) {
    if (tail.length === 0 || tail.length > MINOR_DIGITS) return null;
    return decimalToMinor(`${text.slice(0, last).replace(/[.,]/g, "")}.${tail}`);
  }
  // Only thousands separators: every group after the first must have 3 digits.
  if (mixed || !/^\d{1,3}(?:[.,]\d{3})+$/.test(text)) return null;
  return decimalToMinor(text.replace(/[.,]/g, ""));
}

/** round(value * numerator / denominator), half up, using integers only. */
export function mulDivRound(value: number, numerator: number, denominator: number): number {
  const n = BigInt(assertMinor(value)) * BigInt(numerator);
  const d = BigInt(denominator);
  return Number((n * 2n + d) / (d * 2n));
}

/**
 * Splits `total` across `weights` so the parts always add up to `total`
 * exactly (largest remainder method). No part exceeds its weight as long as
 * total <= sum(weights).
 */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total === 0 || sum === 0) return weights.map(() => 0);
  const t = BigInt(total);
  const s = BigInt(sum);
  const parts = weights.map((w) => Number((t * BigInt(w)) / s));
  let rest = total - parts.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, index) => ({ index, remainder: (t * BigInt(w)) % s }))
    .sort((a, b) =>
      a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
    );
  for (const { index } of order) {
    if (rest === 0) break;
    parts[index] = (parts[index] ?? 0) + 1;
    rest -= 1;
  }
  return parts;
}

export function formatMoney(minor: number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    minorToDecimal(minor) as Intl.StringNumericLiteral,
  );
}
