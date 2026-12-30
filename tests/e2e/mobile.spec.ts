import { expect } from "@playwright/test";
import { addToCart, loginAs, test } from "./helpers";

const PUBLIC = ["/", "/products", "/products/masa-lambasi-hardal", "/kvkk", "/contact", "/login"];
const CUSTOMER = [
  "/cart",
  "/checkout",
  "/account",
  "/account/orders",
  "/account/addresses",
  "/account/profile",
  "/account/security",
  "/account/downloads",
];
const ADMIN = [
  "/admin",
  "/admin/orders",
  "/admin/products",
  "/admin/products/new",
  "/admin/categories",
  "/admin/customers",
  "/admin/coupons",
  "/admin/payments",
  "/admin/audit-log",
];

test("no page scrolls sideways on a phone", async ({ page }) => {
  test.setTimeout(180_000);
  const check = async (paths: string[]) => {
    for (const path of paths) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect.soft(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
    }
  };
  await check(PUBLIC);
  await loginAs(page, "Müşteri", "/products");
  await addToCart(page, "yun-battaniye");
  await check(CUSTOMER);
  await page.context().clearCookies();
  await loginAs(page, "Yönetici", "/admin");
  await check(ADMIN);
});

test("the mobile menu opens, navigates and closes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Menü" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Mutfak" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mutfak" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
