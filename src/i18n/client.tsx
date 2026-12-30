"use client";

import { createContext, useContext, type ReactNode } from "react";
import { siteConfig, type Locale } from "@/config/site";
import type { ErrorCode } from "@/lib/utils/errors";
import { formatMoney } from "@/lib/utils/money";
import type { AdminMessages } from "./messages/admin";
import type { Messages } from "./messages/tr";

const MessagesContext = createContext<{ locale: Locale; m: Messages } | null>(null);
const AdminMessagesContext = createContext<AdminMessages | null>(null);

export function MessagesProvider(props: { locale: Locale; m: Messages; children: ReactNode }) {
  return (
    <MessagesContext value={{ locale: props.locale, m: props.m }}>{props.children}</MessagesContext>
  );
}

export function AdminMessagesProvider(props: { m: AdminMessages; children: ReactNode }) {
  return <AdminMessagesContext value={props.m}>{props.children}</AdminMessagesContext>;
}

export function useI18n() {
  const value = useContext(MessagesContext);
  if (!value) throw new Error("MessagesProvider is missing");
  const { locale, m } = value;
  return {
    locale,
    m,
    money: (minor: number, currency: string = siteConfig.currency) =>
      formatMoney(minor, currency, siteConfig.locales[locale]),
    errorText: (code: ErrorCode) => m.errors[code],
    /** Translates a validation key such as "required". */
    fieldError: (key: string | undefined) =>
      key === undefined
        ? undefined
        : key in m.validation
          ? m.validation[key as keyof Messages["validation"]]
          : m.validation.invalid,
  };
}

export function useAdminMessages() {
  const value = useContext(AdminMessagesContext);
  if (!value) throw new Error("AdminMessagesProvider is missing");
  return value;
}
