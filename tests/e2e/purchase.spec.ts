import { expect } from "@playwright/test";
import { acceptAndPay, addToCart, fillCheckout, fillRegistration, register, test } from "./helpers";

test("a visitor fills a cart, registers, pays and finds the order", async ({ page }) => {
  await addToCart(page, "noktali-defter");
  await addToCart(page, "simge-seti");
  await page.goto("/cart");
  await expect(page.getByTestId("cart-line")).toHaveCount(2);
  await page.getByRole("button", { name: "Adedi artır" }).click();
  // 2 × 249,00 + 149,00 + 79,90 shipping
  await expect(page.getByTestId("order-total")).toHaveText("₺726,90");

  await page.getByRole("link", { name: "Ödemeye geç" }).click();
  await page.waitForURL("**/login**");
  await page.getByRole("main").getByRole("link", { name: "Hesap oluştur" }).click();
  await page.waitForURL("**/register**");
  await fillRegistration(page, `buyer-${crypto.randomUUID().slice(0, 8)}@example.test`);

  // The guest cart came along to checkout.
  await page.waitForURL("**/checkout");
  await expect(page.getByTestId("order-total")).toHaveText("₺726,90");
  await fillCheckout(page);
  await acceptAndPay(page);
  await expect(page.getByText("₺726,90")).toBeVisible();
  await page.getByRole("button", { name: "Başarılı ödeme" }).click();

  await expect(page.getByRole("heading", { name: "Siparişiniz alındı" })).toBeVisible();
  const number = await page.getByTestId("order-number").innerText();
  await page.goto("/account/orders");
  await expect(page.getByTestId("order-row")).toContainText(number);
  await page.getByRole("link", { name: number }).click();
  await expect(page.getByText("Ödendi", { exact: true })).toBeVisible();
  await expect(page.getByText("06420 Çankaya / Ankara").first()).toBeVisible();

  await page.goto("/account/downloads");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "İndir", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("simge-seti.svg");

  await page.goto("/cart");
  await expect(page.getByText("Sepetiniz boş")).toBeVisible();
});

test("a declined payment keeps the cart, and trying again works", async ({ page }) => {
  await register(page, "/products");
  await addToCart(page, "cam-surahi");
  await page.goto("/checkout");
  await fillCheckout(page);
  await acceptAndPay(page);
  await page.getByRole("button", { name: "Reddedilen ödeme" }).click();
  await expect(page.getByRole("heading", { name: "Ödeme tamamlanamadı" })).toBeVisible();

  await page.getByRole("link", { name: "Yeniden deneyin" }).click();
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await page.getByRole("link", { name: "Ödemeye geç" }).click();
  await fillCheckout(page);
  await acceptAndPay(page);
  await page.getByRole("button", { name: "Başarılı ödeme" }).click();
  await expect(page.getByRole("heading", { name: "Siparişiniz alındı" })).toBeVisible();
  await page.goto("/account/orders");
  await expect(page.getByTestId("order-row")).toHaveCount(2);
  await expect(page.getByText("İptal edildi")).toBeVisible();
});

test("a digital product can be bought directly without a shipping address", async ({ page }) => {
  await register(page, "/products/haftalik-planlayici");
  await page.getByRole("button", { name: "Hemen al" }).click();
  await page.waitForURL("**/checkout?product=**");
  await expect(page.getByText("teslimat adresi gerekmez")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Teslimat adresi" })).toHaveCount(0);

  await page.getByLabel("İndirim kodu").fill("hosgeldin10");
  await page.getByRole("button", { name: "Uygula" }).click();
  await expect(page.getByTestId("order-total")).toHaveText("₺89,10");
  await fillCheckout(page);
  await acceptAndPay(page);
  await page.getByRole("button", { name: "Başarılı ödeme" }).click();
  await expect(page.getByRole("link", { name: "İndirmelere gidin" })).toBeVisible();
});

test("checkout explains what is missing", async ({ page }) => {
  await register(page, "/products");
  await addToCart(page, "bez-canta");
  await page.goto("/checkout");
  await page.getByRole("button", { name: /öde$/ }).click();
  await expect(page.getByText("Kırmızı ile işaretli alanları düzeltin.")).toBeVisible();
  await expect(page.getByText("Bu alan gerekli.").first()).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
});
