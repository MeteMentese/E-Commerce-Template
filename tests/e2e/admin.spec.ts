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

test("an administrator ships an order and refunds it", async ({ page, browser }) => {
  await register(page, "/products");
  await addToCart(page, "seramik-kupa-lacivert");
  await page.goto("/checkout");
  await fillCheckout(page);
  await acceptAndPay(page);
  await page.getByRole("button", { name: "Başarılı ödeme" }).click();
  const number = await page.getByTestId("order-number").innerText();

  const context = await newVisitor(browser);
  const admin = await context.newPage();
  await loginAs(admin, "Yönetici", "/admin");
  await expect(admin.getByTestId("revenue")).not.toHaveText("₺0,00");
  await admin.goto(`/admin/orders?q=${number}`);
  await admin.getByRole("link", { name: number }).click();
  await admin.getByLabel("Kargo firması").fill("Test Kargo");
  await admin.getByLabel("Takip numarası").fill("TK123");
  await admin.getByRole("button", { name: "Kargoya verildi olarak işaretle" }).click();
  await expect(admin.getByText("Test Kargo, TK123")).toBeVisible();

  await admin.getByRole("button", { name: "İade et" }).click();
  await admin.getByLabel("İade tutarı").fill("9999");
  await expect(admin.getByRole("button", { name: /iade et$/ })).toBeDisabled();
  await admin.getByLabel("İade tutarı").fill("100");
  await admin.getByRole("button", { name: "₺100,00 iade et" }).click();
  await expect(admin.getByText("Kısmen iade edildi").first()).toBeVisible();
  await admin.goto("/admin/audit-log");
  await expect(admin.getByText("refund.succeeded").first()).toBeVisible();
  await context.close();

  await page.goto("/account/orders");
  await page.getByRole("link", { name: number }).click();
  await expect(page.getByText("Test Kargo, TK123")).toBeVisible();
  await expect(page.getByText("₺100,00")).toBeVisible();
});

test("an administrator creates a product with an image and sells it", async ({ page }) => {
  await loginAs(page, "Yönetici", "/admin/products/new");
  await page.getByLabel("Ad", { exact: true }).fill("Deneme ürünü");
  await page.getByLabel("Ürün kodu").fill("DEN-001");
  await expect(page.getByLabel("Bağlantı adı")).toHaveValue("deneme-urunu");
  await page.getByLabel("Fiyat (₺)", { exact: true }).fill("1.250,50");
  await page.getByLabel("Satılabilir stok").fill("3");
  await page.getByLabel("Durum").selectOption("ACTIVE");

  const upload = page.locator('input[type="file"]').first();
  await upload.setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from("<svg onload=alert(1)>"),
  });
  await expect(page.getByText("Bu dosya türü desteklenmiyor")).toBeVisible();
  await upload.setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await expect(page.getByLabel("Görsel açıklaması")).toHaveValue("Deneme ürünü");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await page.waitForURL("**/admin/products");

  await page.goto("/products/deneme-urunu");
  await expect(page.getByText("₺1.250,50")).toBeVisible();
  await expect(page.getByText("Son 3 adet")).toBeVisible();
});
