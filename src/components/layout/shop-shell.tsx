import Link from "next/link";
import type { ReactNode } from "react";
import { CartProvider } from "@/components/cart/cart-provider";
import { isFeatureEnabled, siteConfig, type Locale, type NavLink } from "@/config/site";
import { getCurrentUser } from "@/features/auth/session";
import { getCartForUser } from "@/features/cart/service";
import { getCategories } from "@/features/products/queries";
import { getLocale, getMessages } from "@/i18n/server";
import { DemoBanner } from "./demo-banner";
import { CartButton, MobileMenu, UserMenu } from "./header-actions";
import { Logo } from "./logo";
import { LanguageSwitcher, ThemeToggle } from "./preferences";
import { SearchForm } from "./search-form";

/** Header, cart and footer around every customer-facing page. */
export async function ShopShell({ children }: { children: ReactNode }) {
  const [user, locale, m, categories] = await Promise.all([
    getCurrentUser(),
    getLocale(),
    getMessages(),
    getCategories(),
  ]);
  const cart = user ? await getCartForUser(user.id) : null;
  const links = siteConfig.navigation.main.map(({ href, label }) => ({
    href,
    label: label[locale],
  }));
  const categoryLinks = categories.map(({ slug, name }) => ({
    href: `/categories/${slug}`,
    label: name,
  }));
  const search = isFeatureEnabled("productSearch");

  return (
    <CartProvider key={user?.id ?? "guest"} initialCart={cart}>
      <div className="flex min-h-dvh flex-col">
        <DemoBanner />
        <header className="sticky top-0 z-40 border-b bg-background">
          <div className="container-page flex h-16 items-center gap-2 lg:gap-8">
            <MobileMenu links={links} categories={categoryLinks} />
            <Logo />
            <nav aria-label={m.nav.main} className="hidden lg:block">
              <ul className="flex gap-6">
                {links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="hover:underline hover:underline-offset-4">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="ml-auto flex items-center gap-1">
              {search && <SearchForm className="mr-2 hidden w-64 md:block" />}
              <div className="max-sm:hidden">
                <ThemeToggle />
              </div>
              <UserMenu user={user && { name: user.fullName, isAdmin: user.role === "ADMIN" }} />
              {isFeatureEnabled("shoppingCart") && <CartButton />}
            </div>
          </div>
          {search && (
            <div className="container-page pb-3 md:hidden">
              <SearchForm />
            </div>
          )}
        </header>
        <main id="content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <SiteFooter locale={locale} />
      </div>
    </CartProvider>
  );
}

async function SiteFooter({ locale }: { locale: Locale }) {
  const m = await getMessages();
  const { contact, navigation, social } = siteConfig;
  const column = (title: string, links: NavLink[]) => (
    <nav aria-label={title}>
      <h2 className="mb-3 font-semibold">{title}</h2>
      <ul className="grid gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="hover:underline hover:underline-offset-4">
              {link.label[locale]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
  return (
    <footer className="mt-20 border-t bg-muted">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid content-start gap-3">
          <Logo />
          <p className="max-w-xs text-muted-foreground">{siteConfig.description[locale]}</p>
          <div className="-ml-2.5 flex items-center gap-2">
            <LanguageSwitcher />
            <div className="sm:hidden">
              <ThemeToggle />
            </div>
          </div>
        </div>
        {column(m.nav.help, navigation.help)}
        {column(m.nav.legal, navigation.legal)}
        <div className="grid content-start gap-2">
          <h2 className="mb-1 font-semibold">{m.nav.contact}</h2>
          <a href={`mailto:${contact.email}`} className="hover:underline">
            {contact.email}
          </a>
          <a href={`tel:${contact.phone.replaceAll(" ", "")}`} className="hover:underline">
            {contact.phone}
          </a>
          <p>{contact.hours[locale]}</p>
          {social.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-4">
              {social.map((link) => (
                <li key={link.href}>
                  <a href={link.href} rel="noreferrer" className="hover:underline">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="container-page">
        <p className="border-t py-5 text-sm text-muted-foreground">
          © {new Date().getFullYear()} {contact.legalName}
        </p>
      </div>
    </footer>
  );
}
