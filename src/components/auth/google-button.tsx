"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { googleLoginAction } from "@/features/auth/actions";
import { useI18n } from "@/i18n/client";

export function GoogleButton({ next }: { next: string }) {
  const { m, errorText } = useI18n();
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-5">
      <Button
        variant="outline"
        pending={pending}
        onClick={() =>
          start(async () => {
            const result = await googleLoginAction(next);
            if (result.ok) window.location.assign(result.data.url);
            else toast.error(errorText(result.code));
          })
        }
      >
        {m.auth.google}
      </Button>
      <p className="flex items-center gap-4 text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {m.auth.or}
      </p>
    </div>
  );
}
