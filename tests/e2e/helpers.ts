import { randomInt } from "node:crypto";
import { test as base, expect, type Browser, type Page } from "@playwright/test";

/** Each browser gets its own address, so the real rate limits stay switched on. */
const clientAddress = () => ({
  "x-e2e-client-ip": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`,
});

export const test = base.extend({
  // Playwright requires the first argument to be a destructuring pattern.

  extraHTTPHeaders: async ({}, provide) => provide(clientAddress()),
});

export function newVisitor(browser: Browser) {
  return browser.newContext({
    baseURL: "http://localhost:3100",
    locale: "tr-TR",
    extraHTTPHeaders: clientAddress(),
  });
}

export async function addToCart(page: Page, slug: string) {
  await page.goto(`/products/${slug}`);
  await page.getByRole("button", { name: "Sepete ekle" }).click();
  await expect(page.getByText("Sepete eklendi")).toBeVisible();
}

export async function register(page: Page, next = "/account") {
  const email = `e2e-${crypto.randomUUID().slice(0, 8)}@example.test`;
  await page.goto(`/register?next=${encodeURIComponent(next)}`);
  await fillRegistration(page, email);
  return email;
}

export async function fillRegistration(page: Page, email: string) {
  await page.getByLabel("Ad soyad").fill("Ece Şahin");
  await page.getByLabel("E-posta").fill(email);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/register"));
}

export async function loginAs(page: Page, role: "Müşteri" | "Yönetici", next = "/account") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: `${role} olarak gir` }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

export async function fillCheckout(page: Page) {
  await page.getByLabel("Cep telefonu").first().fill("0532 111 22 33");
  await page.getByLabel("İl", { exact: true }).fill("Ankara");
  await page.getByLabel("İlçe").fill("Çankaya");
  await page.getByLabel("Cadde, sokak").fill("Atatürk Bulvarı No: 10");
  await page.getByLabel("Posta kodu").fill("06420");
}

export async function acceptAndPay(page: Page) {
  await page.getByLabel(/Ön bilgilendirme formunu/).check();
  await page.getByLabel(/Mesafeli satış sözleşmesini/).check();
  await page.getByRole("button", { name: /öde$/ }).click();
  await page.waitForURL("**/dev/mock-payment**");
}
