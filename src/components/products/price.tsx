import { siteConfig } from "@/config/site";
import { getLocale, getMessages } from "@/i18n/server";
import { cn } from "@/lib/utils/cn";
import { formatMoney } from "@/lib/utils/money";

export async function Price(props: {
  minor: number;
  compareAtMinor?: number | null;
  currency: string;
  className?: string;
}) {
  const [locale, m] = await Promise.all([getLocale(), getMessages()]);
  const format = (minor: number) => formatMoney(minor, props.currency, siteConfig.locales[locale]);
  const reduced = props.compareAtMinor && props.compareAtMinor > props.minor;
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2", props.className)}>
      <span className="font-semibold">{format(props.minor)}</span>
      {reduced && (
        <s className="text-[0.85em] text-muted-foreground">
          <span className="sr-only">{m.products.previousPrice}: </span>
          {format(props.compareAtMinor ?? 0)}
        </s>
      )}
    </span>
  );
}
