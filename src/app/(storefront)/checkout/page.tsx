import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { Alert } from "@/components/ui/alert";
import { isFeatureEnabled } from "@/config/site";
import { requireUserPage } from "@/features/auth/session";
import { getCartForUser, quoteItems } from "@/features/cart/service";
import { listAddresses } from "@/features/users/service";
import { getMessages } from "@/i18n/server";
import { getPaymentProvider } from "@/lib/payments/provider";
import { cartItemSchema } from "@/schemas/cart";
import { formatTurkishPhone } from "@/schemas/common";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).checkout.title, robots: { index: false } };
}

export default async function CheckoutPage(props: PageProps<"/checkout">) {
  const params = await props.searchParams;
  const direct = params.product
    ? cartItemSchema.safeParse({
        productId: params.product,
        quantity: Number(params.quantity ?? 1),
      })
    : null;
  const buyNow = direct?.success && direct.data.quantity > 0 ? direct.data : null;
  const here = buyNow
    ? `/checkout?product=${buyNow.productId}&quantity=${buyNow.quantity}`
    : "/checkout";
  const user = await requireUserPage(here);
  if (!buyNow && !isFeatureEnabled("shoppingCart")) redirect("/products");

  const [quote, addresses, m] = await Promise.all([
    buyNow ? quoteItems([buyNow], { userId: user.id }) : getCartForUser(user.id),
    listAddresses(user.id),
    getMessages(),
  ]);
  if (quote.lines.length === 0) redirect(buyNow ? "/products" : "/cart");
  if (!quote.canCheckout && !buyNow) redirect("/cart");
  const provider = getPaymentProvider();

  return (
    <div className="container-page py-10">
      <h1 className="mb-10 text-3xl sm:text-4xl">{m.checkout.title}</h1>
      {!quote.canCheckout && (
        <Alert tone="error" className="mb-8">
          {m.errors.INSUFFICIENT_STOCK}
        </Alert>
      )}
      <CheckoutForm
        initialQuote={quote}
        buyNow={buyNow}
        customer={{
          fullName: user.fullName,
          email: user.email,
          phone: formatTurkishPhone(user.phone ?? ""),
        }}
        addresses={addresses.map((a) => ({
          id: a.id,
          title: a.title,
          isDefault: a.isDefault,
          fullName: a.fullName,
          phone: formatTurkishPhone(a.phone),
          city: a.city,
          district: a.district,
          neighborhood: a.neighborhood,
          line1: a.line1,
          postalCode: a.postalCode,
        }))}
        needsIdentityNumber={provider.requiresIdentityNumber}
        couponsEnabled={isFeatureEnabled("coupons")}
        mockPayments={provider.name === "mock"}
      />
    </div>
  );
}
