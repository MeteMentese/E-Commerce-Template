import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { siteConfig } from "@/config/site";
import { MessagesProvider } from "@/i18n/client";
import { getLocale, getMessages } from "@/i18n/server";
import { getEnv } from "@/lib/env";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const env = getEnv();
  return {
    metadataBase: new URL(env.APP_URL),
    title: { default: siteConfig.name, template: `%s | ${siteConfig.name}` },
    description: siteConfig.description[locale],
    openGraph: { siteName: siteConfig.name, locale: siteConfig.locales[locale], type: "website" },
    // Development and sandbox shops must not appear in search results.
    robots: env.APP_MODE === "production" ? undefined : { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111816" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const m = await getMessages();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          {...(nonce ? { nonce } : {})}
        >
          <MessagesProvider locale={locale} m={m}>
            <a
              href="#content"
              className="sr-only z-50 rounded-sm bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
            >
              {m.common.skipToContent}
            </a>
            {children}
            <Toaster />
          </MessagesProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
