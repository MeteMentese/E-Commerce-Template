"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import type { ActionResult } from "@/lib/utils/errors";
import { Button } from "./button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "./dialog";

/** Asks before a destructive action. The confirm button repeats the action's name. */
export function ConfirmDialog(props: {
  trigger: ReactNode;
  title: string;
  body: string;
  confirmLabel: string;
  successMessage: string;
  action: () => Promise<ActionResult<unknown>>;
}) {
  const { m, errorText } = useI18n();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{props.trigger}</DialogTrigger>
      <DialogContent title={props.title} description={props.body}>
        <div className="flex flex-wrap justify-end gap-3">
          <DialogClose asChild>
            <Button variant="outline">{m.common.cancel}</Button>
          </DialogClose>
          <Button
            variant="destructive"
            pending={pending}
            onClick={() =>
              start(async () => {
                const result = await props.action();
                if (!result.ok) {
                  toast.error(errorText(result.code));
                  return;
                }
                toast.success(props.successMessage);
                setOpen(false);
              })
            }
          >
            {props.confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
