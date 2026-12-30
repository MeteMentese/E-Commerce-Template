const FOLD: Record<string, string> = {
  ç: "c",
  ğ: "g",
  ı: "i",
  ö: "o",
  ş: "s",
  ü: "u",
  â: "a",
  î: "i",
  û: "u",
};

/**
 * Lowercases with Turkish rules and removes diacritics, so "ISPARTA GÜLÜ",
 * "ısparta gülü" and "isparta gulu" all match each other.
 */
export function foldTurkish(input: string): string {
  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (char) => FOLD[char] ?? char)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(input: string): string {
  return foldTurkish(input)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function buildSearchText(product: { name: string; sku: string; summary: string }): string {
  return foldTurkish(`${product.name} ${product.sku} ${product.summary}`);
}

/** Replaces {placeholders} in a translated message. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
