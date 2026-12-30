import { FlaskConical } from "lucide-react";
import { getMessages } from "@/i18n/server";
import { getDemoState } from "@/lib/env";

/** Always visible while payments or accounts are not real. */
export async function DemoBanner() {
  const { mockPayments, mockAuth, sandboxPayments } = getDemoState();
  if (!mockPayments && !mockAuth && !sandboxPayments) return null;
  const { demo } = await getMessages();
  return (
    <div className="bg-warning-surface text-warning">
      <p className="container-page flex items-center gap-2 py-2 text-sm">
        <FlaskConical className="size-4 shrink-0" aria-hidden />
        {mockPayments
          ? mockAuth
            ? demo.mock
            : demo.mockPayments
          : sandboxPayments
            ? demo.sandbox
            : demo.mock}
      </p>
    </div>
  );
}
