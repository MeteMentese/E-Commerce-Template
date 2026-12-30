"use client";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { m } = useI18n();
  return (
    <main
      id="content"
      className="container-page grid min-h-[60dvh] content-center justify-items-start gap-5 py-16"
    >
      <h1 className="text-3xl sm:text-4xl">{m.errorPage.title}</h1>
      <p className="text-lg">{m.errorPage.body}</p>
      <Button onClick={reset}>{m.common.tryAgain}</Button>
    </main>
  );
}
