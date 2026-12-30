import { describe, expect, it } from "vitest";
import {
  allocate,
  decimalToMinor,
  formatMoney,
  minorToDecimal,
  mulDivRound,
  parseMoneyInput,
} from "@/lib/utils/money";

describe("money", () => {
  it("converts between minor units and decimals without rounding errors", () => {
    expect(minorToDecimal(0)).toBe("0.00");
    expect(minorToDecimal(5)).toBe("0.05");
    expect(minorToDecimal(123_450)).toBe("1234.50");
    expect(decimalToMinor("1234.5")).toBe(123_450);
    expect(decimalToMinor(0.29)).toBe(29); // 0.29 * 100 is 28.999… in floating point
    expect(decimalToMinor("10.510")).toBe(1_051);
    expect(decimalToMinor("10.511")).toBeNull();
    expect(decimalToMinor("1e3")).toBeNull();
    expect(() => minorToDecimal(1.5)).toThrow(RangeError);
  });

  it.each([
    ["1.234,50", 123_450],
    ["1,234.50", 123_450],
    ["1234,5", 123_450],
    ["1234.50", 123_450],
    ["1.234", 123_400],
    ["1.234.567", 123_456_700],
    ["₺ 99,90", 9_990],
    ["99", 9_900],
    ["1.23.4", null],
    ["12,345,6", null],
    ["-5", null],
    ["abc", null],
    ["", null],
  ])("parses typed amount %s", (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });

  it("allocates every last kuruş", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1, [0, 5, 5])).toEqual([0, 1, 0]);
    for (const total of [1, 7, 99, 1_001]) {
      const parts = allocate(total, [333, 333, 334, 1]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("rounds half up with integers", () => {
    expect(mulDivRound(5, 1, 2)).toBe(3);
    expect(mulDivRound(1_000_000_000, 9_999, 10_000)).toBe(999_900_000);
  });

  it("formats Turkish lira", () => {
    expect(formatMoney(123_450, "TRY", "tr-TR")).toBe("₺1.234,50");
  });
});
