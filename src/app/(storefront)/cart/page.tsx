import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CartPageContent } from "@/components/cart/cart-page";
import { isFeatureEnabled } from "@/config/site";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).cart.title, robots: { index: false } };
}

export default async function CartPage() {
  if (!isFeatureEnabled("shoppingCart")) notFound();
  const m = await getMessages();
  return (
    <div className="container-page py-10">
      <h1 className="mb-8 text-3xl sm:text-4xl">{m.cart.title}</h1>
      <CartPageContent couponsEnabled={isFeatureEnabled("coupons")} />
    </div>
  );
}
