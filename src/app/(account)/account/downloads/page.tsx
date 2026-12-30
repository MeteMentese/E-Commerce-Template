import { Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { isFeatureEnabled } from "@/config/site";
import { requireUserPage } from "@/features/auth/session";
import { listDownloadsForUser } from "@/features/orders/queries";
import { getMessages } from "@/i18n/server";
import { fill } from "@/lib/utils/text";

export default async function DownloadsPage() {
  if (!isFeatureEnabled("digitalProducts")) notFound();
  const user = await requireUserPage("/account/downloads");
  const [entitlements, m] = await Promise.all([listDownloadsForUser(user.id), getMessages()]);
  return (
    <>
      <h1 className="mb-8 text-3xl">{m.account.downloads}</h1>
      {entitlements.length === 0 ? (
        <EmptyState title={m.account.noDownloadsTitle} body={m.account.noDownloadsBody} />
      ) : (
        <ul className="border-t">
          {entitlements.map((entitlement) => (
            <li
              key={entitlement.id}
              className="flex flex-wrap items-center justify-between gap-4 border-b py-4"
            >
              <div>
                <p className="font-medium">{entitlement.orderItem.productName}</p>
                <Link
                  href={`/account/orders/${entitlement.orderItem.orderId}`}
                  className="text-muted-foreground underline underline-offset-4"
                >
                  {fill(m.order.number, { number: entitlement.orderItem.order.number })}
                </Link>
              </div>
              {entitlement.status === "REVOKED" ? (
                <p className="text-muted-foreground">{m.account.revoked}</p>
              ) : entitlement.product.digitalFileKey ? (
                <Button variant="outline" asChild>
                  {/* A plain link: the server checks ownership, then sends the file. */}
                  <a href={`/api/downloads/${entitlement.id}`} download>
                    <Download aria-hidden />
                    {m.account.download}
                  </a>
                </Button>
              ) : (
                <p className="text-muted-foreground">{m.account.fileMissing}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
