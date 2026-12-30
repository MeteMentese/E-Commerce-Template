import { parseMoneyInput } from "@/lib/utils/money";

export const SORT_OPTIONS = ["featured", "newest", "price-asc", "price-desc", "name"] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export type ProductFilters = {
  q: string;
  category: string;
  minMinor: number | null;
  maxMinor: number | null;
  inStock: boolean;
  sort: SortOption;
  page: number;
};

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** URL parameters are untrusted: anything unexpected falls back to a default. */
export function parseProductFilters(params: SearchParams): ProductFilters {
  const sort = first(params.sort) as SortOption;
  const page = Number(first(params.page));
  const category = first(params.category);
  return {
    q: first(params.q).slice(0, 80),
    category: /^[a-z0-9-]{1,80}$/.test(category) ? category : "",
    minMinor: clampPrice(first(params.min)),
    maxMinor: clampPrice(first(params.max)),
    inStock: first(params.stock) === "1",
    sort: SORT_OPTIONS.includes(sort) ? sort : "featured",
    page: Number.isInteger(page) && page > 0 && page <= 10_000 ? page : 1,
  };
}

function clampPrice(input: string): number | null {
  const minor = input ? parseMoneyInput(input) : null;
  return minor === null ? null : Math.min(minor, 2_000_000_000);
}
