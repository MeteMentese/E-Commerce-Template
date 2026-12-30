"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

export function QuantityInput(props: {
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { m } = useI18n();
  return (
    <div
      role="group"
      aria-label={m.products.quantity}
      className="inline-flex h-11 w-fit items-center rounded-sm border border-input"
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-10.5"
        aria-label={m.products.decrease}
        disabled={props.disabled || props.value <= 1}
        onClick={() => props.onChange(props.value - 1)}
      >
        <Minus aria-hidden />
      </Button>
      <output className="min-w-8 text-center font-medium" aria-live="polite">
        {props.value}
      </output>
      <Button
        variant="ghost"
        size="icon"
        className="size-10.5"
        aria-label={m.products.increase}
        disabled={props.disabled || props.value >= props.max}
        onClick={() => props.onChange(props.value + 1)}
      >
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
