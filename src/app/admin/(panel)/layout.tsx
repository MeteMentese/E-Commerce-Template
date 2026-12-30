import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DemoBanner } from "@/components/layout/demo-banner";
import { LanguageSwitcher, ThemeToggle } from "@/components/layout/preferences";
import { NavList } from "@/components/ui/nav-list";
import { isFeatureEnabled, siteConfig } from "@/config/site";
import { requireAdminPage } from "@/features/auth/session";
import { AdminMessagesProvider } from "@/i18n/client";
import { getAdminMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getAdminMessages()).title, robots: { index: false, follow: false } };
}

/** Every page and action inside checks the administrator again. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdminPage();
  const m = await getAdminMessages();
  return (
    <AdminMessagesProvider m={m}>
      <DemoBanner />
      <header className="border-b">
        <div className="flex h-16 items-center justify-between gap-4 px-4 lg:px-8">
          <p className="truncate text-lg font-bold">
            {siteConfig.name} <span className="font-normal">{m.title}</span>
          </p>
          <div className="flex items-center gap-1">
            <div className="max-md:hidden">
              <LanguageSwitcher />
            </div>
            <ThemeToggle />
            <Link href="/" className="px-3 whitespace-nowrap underline underline-offset-4">
              {m.storefront}
            </Link>
          </div>
        </div>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 px-4 pb-20 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12 lg:px-8 lg:pt-8">
        <NavList
          label={m.menu}
          className="lg:sticky lg:top-8 lg:self-start"
          items={[
            { href: "/admin", label: m.dashboard, exact: true },
            { href: "/admin/orders", label: m.orders },
            { href: "/admin/products", label: m.products },
            { href: "/admin/categories", label: m.categories },
            { href: "/admin/customers", label: m.customers },
            ...(isFeatureEnabled("coupons") ? [{ href: "/admin/coupons", label: m.coupons }] : []),
            { href: "/admin/payments", label: m.payments },
            { href: "/admin/audit-log", label: m.audit },
          ]}
        />
        <main id="content" tabIndex={-1} className="min-w-0 outline-none">
          {children}
        </main>
      </div>
    </AdminMessagesProvider>
  );
}
