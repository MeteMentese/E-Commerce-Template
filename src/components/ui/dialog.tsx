"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils/cn";
import { Button } from "./button";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent(props: {
  title: string;
  description?: ReactNode;
  /** "sheet" slides in from the side; use it for menus and filters. */
  layout?: "center" | "sheet";
  className?: string;
  children: ReactNode;
}) {
  const { m } = useI18n();
  const sheet = props.layout === "sheet";
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        {...(props.description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "fixed z-50 grid content-start gap-5 overflow-y-auto bg-background p-6 shadow-xl",
          sheet
            ? "inset-y-0 left-0 w-[min(22rem,88vw)] data-[state=open]:animate-in data-[state=open]:slide-in-from-left"
            : "top-1/2 left-1/2 max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-md data-[state=open]:animate-in data-[state=open]:fade-in-0",
          props.className,
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1.5">
            <DialogPrimitive.Title className="text-xl">{props.title}</DialogPrimitive.Title>
            {props.description && (
              <DialogPrimitive.Description className="text-muted-foreground">
                {props.description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={m.common.close}
              className="-mt-1 -mr-2"
            >
              <X aria-hidden />
            </Button>
          </DialogPrimitive.Close>
        </div>
        {props.children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
