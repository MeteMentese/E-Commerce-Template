import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { siteConfig, type Locale } from "@/config/site";
import { adminMessages } from "./messages/admin";
import { en } from "./messages/en";
import { tr, type Messages } from "./messages/tr";

export const LOCALE_COOKIE = "locale";
const dictionaries: Record<Locale, Messages> = { tr, en };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && value in dictionaries;
}

export const getLocale = cache(async (): Promise<Locale> => {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : siteConfig.defaultLocale;
});

export async function getMessages(): Promise<Messages> {
  return dictionaries[await getLocale()];
}

export async function getAdminMessages() {
  return adminMessages[await getLocale()];
}
