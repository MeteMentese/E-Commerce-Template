"use client";

import type { ReactNode } from "react";
import type { CartView } from "@/features/cart/types";
import { useI18n } from "@/i18n/client";

export function TotalsList(props: {
  totals: Pick<
    CartView,
    | "currency"
    | "subtotalMinor"
    | "discountMinor"
    | "shippingMinor"
    | "taxMinor"
    | "taxIncluded"
    | "totalMinor"
    | "requiresShipping"
  >;
}) {
  const { m, money } = useI18n();
  const t = props.totals;
  const amount = (minor: number) => money(minor, t.currency);
  const row = (label: string, value: ReactNode) => (
    <div className="flex justify-between gap-4">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <dl className="grid gap-2.5">
      {row(m.summary.subtotal, amount(t.subtotalMinor))}
      {t.discountMinor > 0 && row(m.summary.discount, `-${amount(t.discountMinor)}`)}
      {t.requiresShipping &&
        row(m.summary.shipping, t.shippingMinor === 0 ? m.summary.free : amount(t.shippingMinor))}
      {!t.taxIncluded && row(m.summary.taxExcluded, amount(t.taxMinor))}
      <div className="flex justify-between gap-4 border-t pt-3 text-xl font-semibold">
        <dt>{m.summary.total}</dt>
        <dd data-testid="order-total">{amount(t.totalMinor)}</dd>
      </div>
      {t.taxIncluded && t.taxMinor > 0 && (
        <div className="flex justify-between gap-4 text-sm text-muted-foreground">
          <dt>{m.summary.taxIncluded}</dt>
          <dd>{amount(t.taxMinor)}</dd>
        </div>
      )}
    </dl>
  );
}
