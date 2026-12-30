import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { getLocale, getMessages } from "@/i18n/server";
import { getDb } from "@/lib/database/client";
import { getEnv } from "@/lib/env";
import { assertMockPaymentsAllowed } from "@/lib/payments/mock/provider";
import { formatMoney } from "@/lib/utils/money";

export const metadata: Metadata = { robots: { index: false } };

/** Stand-in for the provider's hosted page. Answers 404 outside development. */
export default async function MockPaymentPage(props: PageProps<"/dev/mock-payment">) {
  try {
    assertMockPaymentsAllowed(getEnv());
  } catch {
    notFound();
  }
  const { token } = await props.searchParams;
  const [locale, m] = await Promise.all([getLocale(), getMessages()]);
  const session =
    typeof token === "string"
      ? await getDb().mockPaymentSession.findUnique({ where: { token } })
      : null;

  return (
    <main
      id="content"
      className="m-auto mt-[8vh] grid w-[min(30rem,calc(100vw-2rem))] gap-6 rounded-sm border-2 border-dashed border-warning bg-background p-8"
    >
      <div className="grid gap-2">
        <h1 className="text-2xl">{m.mockPayment.title}</h1>
        <p className="text-muted-foreground">{m.mockPayment.body}</p>
      </div>
      {!session ? (
        <p role="alert">{m.mockPayment.gone}</p>
      ) : (
        <>
          <p className="flex justify-between border-y py-4 text-xl">
            <span>{m.mockPayment.amount}</span>
            <strong>
              {formatMoney(session.amountMinor, session.currency, siteConfig.locales[locale])}
            </strong>
          </p>
          <form method="post" action="/api/payments/mock/complete" className="grid gap-3">
            <input type="hidden" name="token" value={session.token} />
            <p className="font-medium">{m.mockPayment.choose}</p>
            <Button type="submit" name="outcome" value="SUCCESS">
              {m.mockPayment.success}
            </Button>
            <Button type="submit" name="outcome" value="FAILURE" variant="outline">
              {m.mockPayment.failure}
            </Button>
            <Button type="submit" name="outcome" value="REVIEW" variant="outline">
              {m.mockPayment.review}
            </Button>
          </form>
        </>
      )}
    </main>
  );
}
