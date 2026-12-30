"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";

export type NavItem = { href: string; label: string; exact?: boolean };

/** Side navigation that becomes a scrollable row on small screens. */
export function NavList(props: { items: NavItem[]; label: string; className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={props.label} className={props.className}>
      <ul className="flex gap-1 overflow-x-auto max-lg:-mx-4 max-lg:border-b max-lg:px-4 lg:grid">
        {props.items.map((item) => {
          const current = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "block px-3 py-2.5 whitespace-nowrap hover:bg-accent lg:rounded-sm",
                  current &&
                    "font-semibold max-lg:border-b-3 max-lg:border-foreground lg:bg-secondary",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
