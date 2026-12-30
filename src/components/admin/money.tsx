import { siteConfig } from "@/config/site";
import { getLocale } from "@/i18n/server";
import { formatDate } from "@/lib/utils/dates";
import { formatMoney } from "@/lib/utils/money";

/** Formatters bound to the current language, for server components. */
export async function getFormatters() {
  const locale = await getLocale();
  return {
    money: (minor: number, currency: string = siteConfig.currency) =>
      formatMoney(minor, currency, siteConfig.locales[locale]),
    date: (date: Date) => formatDate(date, locale, true),
    day: (date: Date) => formatDate(date, locale),
    number: (value: number) => new Intl.NumberFormat(siteConfig.locales[locale]).format(value),
  };
}
