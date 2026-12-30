import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ShopShell } from "@/components/layout/shop-shell";
import { NavList } from "@/components/ui/nav-list";
import { isFeatureEnabled } from "@/config/site";
import { requireUserPage } from "@/features/auth/session";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).account.title, robots: { index: false } };
}

/** Pages below check the user again; layouts are not re-run on every navigation. */
export default async function AccountLayout({ children }: { children: ReactNode }) {
  await requireUserPage("/account");
  const { account: m } = await getMessages();
  return (
    <ShopShell>
      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-14">
        <NavList
          label={m.menu}
          className="lg:sticky lg:top-24 lg:self-start"
          items={[
            { href: "/account", label: m.overview, exact: true },
            { href: "/account/orders", label: m.orders },
            ...(isFeatureEnabled("digitalProducts")
              ? [{ href: "/account/downloads", label: m.downloads }]
              : []),
            { href: "/account/addresses", label: m.addresses },
            { href: "/account/profile", label: m.profile },
            { href: "/account/security", label: m.security },
          ]}
        />
        <div className="min-w-0">{children}</div>
      </div>
    </ShopShell>
  );
}
