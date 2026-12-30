"use client";

import { LayoutDashboard, LogOut, Menu, Package, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logoutAction } from "@/features/auth/actions";
import { useI18n } from "@/i18n/client";
import { fill } from "@/lib/utils/text";
import { LanguageSwitcher } from "./preferences";

export function CartButton() {
  const { cart } = useCart();
  const { m } = useI18n();
  const count = cart.itemCount;
  return (
    <Button variant="ghost" asChild className="px-3">
      <Link href="/cart" aria-label={count > 0 ? fill(m.nav.cartWithCount, { count }) : m.nav.cart}>
        <ShoppingBag aria-hidden />
        {count > 0 && (
          <span className="font-semibold" aria-hidden data-testid="cart-count">
            {count}
          </span>
        )}
      </Link>
    </Button>
  );
}

export async function logOut() {
  await logoutAction();
  // A full load clears everything the previous session left in memory.
  window.location.assign("/");
}

export function UserMenu({ user }: { user: { name: string; isAdmin: boolean } | null }) {
  const { m } = useI18n();
  if (!user) {
    return (
      <Button variant="ghost" asChild className="px-3">
        <Link href="/login">
          <User aria-hidden />
          <span className="max-sm:sr-only">{m.nav.login}</span>
        </Link>
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="px-3">
          <User aria-hidden />
          <span className="max-w-32 truncate max-sm:sr-only">{user.name || m.nav.account}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem asChild>
          <Link href="/account">
            <User aria-hidden />
            {m.nav.account}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account/orders">
            <Package aria-hidden />
            {m.account.orders}
          </Link>
        </DropdownMenuItem>
        {user.isAdmin && (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <LayoutDashboard aria-hidden />
              {m.nav.admin}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logOut()}>
          <LogOut aria-hidden />
          {m.nav.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type MenuLink = { href: string; label: string };

export function MobileMenu(props: { links: MenuLink[]; categories: MenuLink[] }) {
  const { m } = useI18n();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const render = (links: MenuLink[]) =>
    links.map((link) => (
      <li key={link.href}>
        <Link
          href={link.href}
          onClick={() => setOpen(false)}
          aria-current={pathname === link.href ? "page" : undefined}
          className="block border-b py-3 text-lg aria-[current=page]:font-semibold"
        >
          {link.label}
        </Link>
      </li>
    ));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="-ml-3 lg:hidden" aria-label={m.common.menu}>
          <Menu aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent title={m.common.menu} layout="sheet">
        <nav aria-label={m.nav.main} className="grid gap-6">
          <ul>{render(props.links)}</ul>
          {props.categories.length > 0 && (
            <div>
              <h2 className="text-sm font-medium text-muted-foreground">{m.nav.categories}</h2>
              <ul>{render(props.categories)}</ul>
            </div>
          )}
        </nav>
        <LanguageSwitcher />
      </DialogContent>
    </Dialog>
  );
}
