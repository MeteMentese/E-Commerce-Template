import { commerceConfig } from "@/config/commerce";
import { mulDivRound } from "@/lib/utils/money";

export type TaxConfig = typeof commerceConfig.tax;

/**
 * Demonstration tax module: one rate for the whole order. Replace this function
 * when products need different rates; callers only depend on its return value.
 */
export function calculateTax(
  taxableMinor: number,
  config: TaxConfig = commerceConfig.tax,
): { taxMinor: number; included: boolean } {
  if (config.mode === "none") return { taxMinor: 0, included: true };
  if (config.mode === "included") {
    return {
      taxMinor: mulDivRound(taxableMinor, config.rateBps, 10_000 + config.rateBps),
      included: true,
    };
  }
  return { taxMinor: mulDivRound(taxableMinor, config.rateBps, 10_000), included: false };
}
