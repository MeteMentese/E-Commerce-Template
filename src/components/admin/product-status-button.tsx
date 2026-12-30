"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setProductStatusAction } from "@/features/admin/actions";
import { useAdminMessages, useI18n } from "@/i18n/client";

type Status = "ACTIVE" | "DRAFT" | "ARCHIVED";

export function ProductStatusButton({ id, status }: { id: string; status: Status }) {
  const m = useAdminMessages();
  const { errorText } = useI18n();
  const [pending, start] = useTransition();
  const change = (next: Status) =>
    start(async () => {
      const result = await setProductStatusAction(id, next);
      if (result.ok) toast.success(m.statusChanged);
      else toast.error(errorText(result.code));
    });
  return (
    <div className="flex justify-end gap-4">
      <Button
        variant="link"
        size="inline"
        disabled={pending}
        onClick={() => change(status === "ACTIVE" ? "DRAFT" : "ACTIVE")}
      >
        {status === "ACTIVE" ? m.deactivate : m.activate}
      </Button>
      {status !== "ARCHIVED" && (
        <Button variant="link" size="inline" disabled={pending} onClick={() => change("ARCHIVED")}>
          {m.archive}
        </Button>
      )}
    </div>
  );
}
