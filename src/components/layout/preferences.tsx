"use client";

import { Moon, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { siteConfig, type Locale } from "@/config/site";
import { setLocaleAction } from "@/i18n/actions";
import { useI18n } from "@/i18n/client";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const { m } = useI18n();
  // Both icons are rendered and CSS shows one, so the server HTML always matches.
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Moon className="dark:hidden" aria-hidden />
      <Sun className="hidden dark:block" aria-hidden />
      <span className="sr-only dark:hidden">{m.common.darkMode}</span>
      <span className="sr-only hidden dark:inline">{m.common.lightMode}</span>
    </Button>
  );
}

const LANGUAGE_NAMES: Record<Locale, string> = { tr: "Türkçe", en: "English" };

export function LanguageSwitcher() {
  const { locale, m } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={m.common.language} className="flex gap-1">
      {(Object.keys(siteConfig.locales) as Locale[]).map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-pressed={option === locale}
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setLocaleAction(option);
              router.refresh();
            })
          }
          className="min-h-9 rounded-sm border border-transparent px-2.5 hover:bg-accent aria-pressed:border-foreground"
        >
          {LANGUAGE_NAMES[option]}
        </button>
      ))}
    </div>
  );
}
