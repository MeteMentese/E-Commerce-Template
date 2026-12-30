import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getMessages } from "@/i18n/server";

export default async function NotFound() {
  const { errorPage: m } = await getMessages();
  return (
    <main
      id="content"
      className="container-page grid min-h-[60dvh] content-center justify-items-start gap-5 py-16"
    >
      <h1 className="text-3xl sm:text-4xl">{m.notFoundTitle}</h1>
      <p className="text-lg">{m.notFoundBody}</p>
      <Button asChild>
        <Link href="/">{m.home}</Link>
      </Button>
    </main>
  );
}
