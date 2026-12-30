import { Search } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { cn } from "@/lib/utils/cn";

/** A plain GET form, so search works without JavaScript. */
export async function SearchForm({ className }: { className?: string }) {
  const m = await getMessages();
  return (
    <form action="/products" role="search" className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        type="search"
        name="q"
        maxLength={80}
        aria-label={m.products.searchPlaceholder}
        placeholder={m.products.searchPlaceholder}
        className="h-11 w-full rounded-sm border border-transparent bg-muted pr-3 pl-9 placeholder:text-muted-foreground hover:border-input"
      />
    </form>
  );
}
