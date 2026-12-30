import { siteConfig, type Locale } from "@/config/site";

export function formatDate(date: Date, locale: Locale, withTime = false): string {
  return new Intl.DateTimeFormat(siteConfig.locales[locale], {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: siteConfig.timeZone,
  }).format(date);
}

/** Minutes the shop's time zone is ahead of UTC at a given moment. */
function offsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: siteConfig.timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const local = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((local - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

/** "2026-06-15" -> the moment that day starts (or ends) in the shop's time zone. */
export function zonedDay(day: string, edge: "start" | "end"): Date {
  const utc = new Date(`${day}T${edge === "start" ? "00:00:00.000" : "23:59:59.999"}Z`);
  return new Date(utc.getTime() - offsetMinutes(utc) * 60_000);
}

/** The calendar day of a moment in the shop's time zone, as YYYY-MM-DD. */
export function toZonedDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: siteConfig.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
