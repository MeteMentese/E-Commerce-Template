"use client";

import { X } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CartView } from "@/features/cart/types";
import { useI18n } from "@/i18n/client";
import type { ActionResult, ErrorCode } from "@/lib/utils/errors";

export function CouponForm(props: {
  coupon: CartView["coupon"];
  apply: (code: string | null) => Promise<ActionResult<CartView>>;
}) {
  const { m, errorText } = useI18n();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<ErrorCode | null>(null);
  const [pending, start] = useTransition();
  const shownError = error ?? props.coupon?.error ?? null;

  const submit = (value: string | null) =>
    start(async () => {
      const result = await props.apply(value);
      if (!result.ok) {
        setError(result.code);
        return;
      }
      setError(null);
      setCode("");
      if (value !== null) toast.success(m.summary.couponApplied);
    });

  if (props.coupon) {
    return (
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2 rounded-sm bg-secondary py-1 pr-1 pl-3">
          <span className="font-medium">{props.coupon.code}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={m.summary.couponRemove}
            pending={pending}
            onClick={() => submit(null)}
          >
            {!pending && <X aria-hidden />}
          </Button>
        </div>
        {shownError && <p className="text-sm text-destructive">{errorText(shownError)}</p>}
      </div>
    );
  }
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {m.summary.couponLabel}
      </label>
      {/* Not a <form>: at checkout this sits inside the order form. */}
      <div className="flex gap-2">
        <Input
          id={id}
          value={code}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? `${id}-error` : undefined}
          onChange={(event) => setCode(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (code.trim()) submit(code.trim());
          }}
        />
        <Button
          variant="outline"
          pending={pending}
          disabled={!code.trim()}
          onClick={() => submit(code.trim())}
        >
          {m.summary.couponApply}
        </Button>
      </div>
      {shownError && (
        <p id={`${id}-error`} className="text-sm text-destructive" role="alert">
          {errorText(shownError)}
        </p>
      )}
    </div>
  );
}
