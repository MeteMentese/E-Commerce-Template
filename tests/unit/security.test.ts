import { describe, expect, it } from "vitest";
import { escapeHtml, orderConfirmationEmail } from "@/lib/email/templates";
import { buildContentSecurityPolicy } from "@/lib/security/csp";
import { redact } from "@/lib/security/logger";
import { safeRedirectPath } from "@/lib/security/redirect";
import { detectImageType, isSafeObjectKey, safeFileName } from "@/lib/storage/validation";
import { foldTurkish, slugify } from "@/lib/utils/text";
import { mergeQuantity, maxQuantityFor } from "@/features/cart/rules";
import { isValidTurkishId, normalizeTurkishPhone } from "@/schemas/common";
import { parseProductFilters } from "@/features/products/filters";

describe("redirects", () => {
  it.each([
    ["/checkout?product=1", "/checkout?product=1"],
    ["//evil.example", "/account"],
    ["/\\evil.example", "/account"],
    ["https://evil.example", "/account"],
    ["javascript:alert(1)", "/account"],
    ["/ok\nSet-Cookie: a=b", "/account"],
    [undefined, "/account"],
  ])("%s -> %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });
});

describe("log redaction", () => {
  it("removes credentials, card data and personal data at any depth", () => {
    expect(
      redact({
        orderId: "1",
        cardNumber: "4111",
        nested: { apiKey: "k", email: "a@b.c", cvc: "123", items: [{ providerToken: "t" }] },
      }),
    ).toEqual({
      orderId: "1",
      cardNumber: "[redacted]",
      nested: {
        apiKey: "[redacted]",
        email: "[redacted]",
        cvc: "[redacted]",
        items: [{ providerToken: "[redacted]" }],
      },
    });
  });
});

describe("uploads", () => {
  it("detects images from their bytes and refuses SVG and HTML", () => {
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.extension).toBe("jpg");
    expect(detectImageType(new TextEncoder().encode("RIFF0000WEBPVP8 "))?.extension).toBe("webp");
    expect(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("<!doctype html>"))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });

  it("refuses path traversal and cleans file names", () => {
    expect(isSafeObjectKey("products/guide-1.pdf")).toBe(true);
    for (const key of ["../secret", "/etc/passwd", "a//b", "a/../b", "a b", ""]) {
      expect(isSafeObjectKey(key)).toBe(false);
    }
    expect(safeFileName('a"\r\nb.pdf')).toBe("a___b.pdf");
  });
});

describe("content security policy", () => {
  it("allows no third-party scripts and no eval in production", () => {
    const csp = buildContentSecurityPolicy({
      nonce: "abc",
      isDevelopment: false,
      isHttps: true,
      supabaseUrl: "https://x.supabase.co/path",
    });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' blob: data: https://x.supabase.co;");
  });
});

describe("emails", () => {
  it("escapes customer-controlled values", () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
    const { html } = orderConfirmationEmail("tr", {
      number: "1",
      name: "<script>alert(1)</script>",
      url: "https://shop.example.com",
      items: [],
      subtotal: "",
      discount: null,
      shipping: null,
      total: "",
      carrier: null,
      trackingNumber: null,
      simulated: true,
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("test siparişidir");
  });
});

describe("Turkish input", () => {
  it("folds text for search and slugs", () => {
    for (const text of ["ISPARTA GÜLÜ", "ısparta gülü", "Isparta Gulu"]) {
      expect(foldTurkish(text)).toBe("isparta gulu");
    }
    expect(foldTurkish("İSTANBUL")).toBe(foldTurkish("istanbul"));
    expect(slugify("Şık Çay Bardağı (6'lı)")).toBe("sik-cay-bardagi-6-li");
  });

  it("normalises phone numbers and checks identity numbers", () => {
    for (const text of ["0532 000 00 00", "+90 (532) 000-00-00", "5320000000"]) {
      expect(normalizeTurkishPhone(text)).toBe("+905320000000");
    }
    expect(normalizeTurkishPhone("12345")).toBeNull();
    expect(isValidTurkishId("10000000146")).toBe(true);
    expect(isValidTurkishId("10000000147")).toBe(false);
  });
});

describe("cart rules", () => {
  const product = { type: "PHYSICAL" as const, trackInventory: true, stock: 3 };
  it("limits quantities by stock, by configuration and to one for digital goods", () => {
    expect(maxQuantityFor(product)).toBe(3);
    expect(maxQuantityFor({ ...product, stock: 500 })).toBe(10);
    expect(maxQuantityFor({ type: "DIGITAL", trackInventory: false, stock: 0 })).toBe(1);
  });
  it("keeps the larger quantity when merging, so repeating the merge changes nothing", () => {
    const once = mergeQuantity(1, 2, 10);
    expect(once).toBe(2);
    expect(mergeQuantity(once, 2, 10)).toBe(2);
    expect(mergeQuantity(4, 9, 5)).toBe(5);
  });
});

describe("product filters", () => {
  it("ignores malformed URL parameters", () => {
    expect(
      parseProductFilters({ sort: "drop table", page: "-3", min: "abc", category: "../x" }),
    ).toMatchObject({ sort: "featured", page: 1, minMinor: null, category: "" });
    expect(parseProductFilters({ min: "1.250,50", page: "2" })).toMatchObject({
      minMinor: 125_050,
      page: 2,
    });
  });
});
