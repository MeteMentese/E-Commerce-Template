import { expect } from "@playwright/test";
import {
  acceptAndPay,
  addToCart,
  fillCheckout,
  loginAs,
  newVisitor,
  register,
  test,
} from "./helpers";

test("signed-out visitors are sent to login and come back afterwards", async ({ page }) => {
  for (const path of ["/account", "/account/orders", "/checkout", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}`));
  }
  await loginAs(page, "Müşteri", "/account/addresses");
  await expect(page).toHaveURL(/\/account\/addresses$/);
  await page.goto("/login?next=https://evil.example");
  await expect(page).toHaveURL(/localhost:3100\/account$/);
});

test("customers cannot open the admin panel", async ({ page }) => {
  await loginAs(page, "Müşteri");
  for (const path of ["/admin", "/admin/orders", "/admin/products/new"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
  }
});

test("customers cannot see each other's orders or fake a success page", async ({
  page,
  browser,
}) => {
  await register(page, "/products");
  await addToCart(page, "celik-termos");
  await page.goto("/checkout");
  await fillCheckout(page);
  await acceptAndPay(page);

  // Not paid yet: opening the success address changes nothing.
  await page.goto("/account/orders");
  await page.getByTestId("order-row").getByRole("link").click();
  await page.waitForURL("**/account/orders/*");
  const id = page.url().split("/").pop();
  await page.goto(`/checkout/success?order=${id}`);
  await expect(page.getByRole("heading", { name: "Ödemeniz doğrulanıyor" })).toBeVisible();

  const context = await newVisitor(browser);
  const stranger = await context.newPage();
  await register(stranger);
  // The account area streams, so the status is already sent; the content counts.
  await stranger.goto(`/account/orders/${id}`);
  await expect(stranger.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
  await expect(stranger.getByText("Çelik termos")).toHaveCount(0);
  expect((await stranger.goto(`/checkout/success?order=${id}`))?.status()).toBe(404);
  expect((await stranger.request.get(`/api/orders/${id}/status`)).status()).toBe(404);
  await context.close();
});

test("API routes reject forged and anonymous requests", async ({ request }) => {
  const checkout = await request.post("/api/checkout", { data: {} });
  expect(checkout.status()).toBe(403); // no Origin header
  const anonymous = await request.post("/api/checkout", {
    data: {},
    headers: { origin: "http://localhost:3100" },
  });
  expect(anonymous.status()).toBe(401);
  const foreign = await request.post("/api/checkout", {
    data: {},
    headers: { origin: "https://evil.example" },
  });
  expect(foreign.status()).toBe(403);
  expect((await request.get("/api/cron/reconcile")).status()).toBe(401);
  const download = await request.get("/api/downloads/00000000-0000-4000-8000-000000000000");
  expect(download.status()).toBe(401);
});
