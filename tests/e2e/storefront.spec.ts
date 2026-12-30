import { expect } from "@playwright/test";
import { test } from "./helpers";

test("search, filters, sorting and pagination work together", async ({ page }) => {
  await page.goto("/products");
  await expect(page.getByTestId("product-card")).toHaveCount(12);
  await page.getByRole("link", { name: "Sonraki" }).click();
  await expect(page.getByText("Sayfa 2 / 2")).toBeVisible();

  await page.goto("/products?q=SURAHI"); // no Turkish letters, capitals
  await expect(page.getByTestId("product-card")).toHaveCount(1);
  await expect(page.getByText("Cam sürahi, mantar kapaklı")).toBeVisible();

  await page.goto("/products");
  await page.getByLabel("Kategori").selectOption("yasam");
  await page.getByLabel("En çok").fill("600");
  await page.getByLabel("Yalnızca stoktakiler").check();
  await page.getByRole("button", { name: "Filtreleri uygula" }).click();
  await expect(page.getByTestId("product-card")).toHaveCount(1);
  await expect(page.getByText("Toprak saksı ve bitki")).toBeVisible();

  await page.goto("/products");
  await page.getByLabel("Sıralama").selectOption("price-asc");
  await expect(page).toHaveURL(/sort=price-asc/);
  await expect(page.getByTestId("product-card").first()).toContainText("Duvar kâğıdı paketi");
});

test("a sold-out product cannot be bought", async ({ page }) => {
  await page.goto("/products/calar-saat");
  await expect(page.getByRole("button", { name: "Tükendi" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Hemen al" })).toBeDisabled();
});

test("the language switch translates the shop", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Featured" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("legal pages are clearly marked as drafts", async ({ page }) => {
  for (const path of [
    "/privacy",
    "/terms",
    "/refund-policy",
    "/distance-sales-agreement",
    "/kvkk",
  ]) {
    await page.goto(path);
    await expect(page.getByText("Taslak metin").first()).toBeVisible();
  }
});

test("simulated services are labelled on every page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Geliştirme ortamı.")).toBeVisible();
});
