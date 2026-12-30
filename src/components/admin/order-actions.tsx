"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { CheckboxField, Field } from "@/components/ui/field";
import { Checkbox, Input } from "@/components/ui/input";
import {
  recheckPaymentAction,
  refundAction,
  resolveRefundAction,
  resolveReviewAction,
  updateFulfillmentAction,
} from "@/features/admin/actions";
import type { FulfillmentTarget } from "@/features/orders/transitions";
import { useAdminMessages, useI18n } from "@/i18n/client";
import type { ErrorCode } from "@/lib/utils/errors";
import { minorToDecimal, parseMoneyInput } from "@/lib/utils/money";
import { fill } from "@/lib/utils/text";

export function FulfillmentForm(props: { orderId: string; targets: FulfillmentTarget[] }) {
  const m = useAdminMessages();
  const { errorText } = useI18n();
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [pending, start] = useTransition();
  if (props.targets.length === 0) {
    return <p className="text-muted-foreground">{m.fulfillmentDone}</p>;
  }
  const labels: Record<FulfillmentTarget, string> = {
    PROCESSING: m.markProcessing,
    SHIPPED: m.markShipped,
    DELIVERED: m.markDelivered,
  };
  return (
    <div className="grid gap-4">
      {props.targets.includes("SHIPPED") && (
        <>
          <Field label={m.carrier} optional>
            {(control) => (
              <Input
                {...control}
                value={carrier}
                maxLength={80}
                onChange={(event) => setCarrier(event.target.value)}
              />
            )}
          </Field>
          <Field label={m.tracking} hint={m.shippedNote} optional>
            {(control) => (
              <Input
                {...control}
                value={trackingNumber}
                maxLength={80}
                onChange={(event) => setTrackingNumber(event.target.value)}
              />
            )}
          </Field>
        </>
      )}
      {props.targets.map((target) => (
        <Button
          key={target}
          variant={target === props.targets.at(-1) ? "default" : "outline"}
          className="h-auto min-h-11 py-2 whitespace-normal"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await updateFulfillmentAction({
                orderId: props.orderId,
                target,
                carrier,
                trackingNumber,
              });
              if (result.ok) toast.success(m.fulfillmentUpdated);
              else toast.error(errorText(result.code));
            })
          }
        >
          {labels[target]}
        </Button>
      ))}
    </div>
  );
}

export function RefundDialog(props: {
  paymentId: string;
  refundableMinor: number;
  currency: string;
}) {
  const m = useAdminMessages();
  const { money, errorText } = useI18n();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(minorToDecimal(props.refundableMinor).replace(".", ","));
  const [reason, setReason] = useState("");
  const [restock, setRestock] = useState(false);
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [pending, start] = useTransition();
  const minor = parseMoneyInput(amount);
  const valid = minor !== null && minor > 0 && minor <= props.refundableMinor;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {m.refund}
        </Button>
      </DialogTrigger>
      <DialogContent title={m.refundTitle} description={m.refundBody}>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            start(async () => {
              const result = await refundAction({
                paymentId: props.paymentId,
                amount,
                reason,
                restock,
                idempotencyKey,
              });
              if (result.ok) {
                toast.success(m.refundDone);
                setOpen(false);
                return;
              }
              setFailure(result.code);
              // Only a definite refusal may be tried again as a new refund.
              if (["REFUND_FAILED", "REFUND_AMOUNT_INVALID"].includes(result.code)) {
                setIdempotencyKey(crypto.randomUUID());
              }
            });
          }}
        >
          <Field
            label={m.refundAmount}
            hint={fill(m.refundable, { amount: money(props.refundableMinor, props.currency) })}
            error={amount && !valid ? "invalidAmount" : undefined}
          >
            {(control) => (
              <Input
                {...control}
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            )}
          </Field>
          <Field label={m.refundReason} hint={m.refundReasonHint} optional>
            {(control) => (
              <Input
                {...control}
                value={reason}
                maxLength={200}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </Field>
          <CheckboxField label={m.restock}>
            {(control) => (
              <Checkbox
                {...control}
                checked={restock}
                onChange={(event) => setRestock(event.target.checked)}
              />
            )}
          </CheckboxField>
          {failure && <Alert tone="error">{errorText(failure)}</Alert>}
          <Button type="submit" variant="destructive" pending={pending} disabled={!valid}>
            {fill(m.refundConfirm, { amount: money(minor ?? 0, props.currency) })}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ResolveRefund({ refundId }: { refundId: string }) {
  const m = useAdminMessages();
  const { m: shop, errorText } = useI18n();
  const [pending, start] = useTransition();
  const resolve = (outcome: "SUCCEEDED" | "FAILED") =>
    start(async () => {
      const result = await resolveRefundAction(refundId, outcome);
      if (result.ok) toast.success(shop.common.saved);
      else toast.error(errorText(result.code));
    });
  return (
    <Alert tone="warning" title={m.resolveUnknown}>
      <p>{m.resolveUnknownBody}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          className="text-foreground"
          disabled={pending}
          onClick={() => resolve("SUCCEEDED")}
        >
          {m.resolveSucceeded}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="text-foreground"
          disabled={pending}
          onClick={() => resolve("FAILED")}
        >
          {m.resolveFailed}
        </Button>
      </div>
    </Alert>
  );
}

export function ResolveReviewButton({ orderId }: { orderId: string }) {
  const m = useAdminMessages();
  const { m: shop, errorText } = useI18n();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      className="justify-self-start text-foreground"
      pending={pending}
      onClick={() =>
        start(async () => {
          const result = await resolveReviewAction(orderId);
          if (result.ok) toast.success(shop.common.saved);
          else toast.error(errorText(result.code));
        })
      }
    >
      {m.reviewResolve}
    </Button>
  );
}

export function RecheckPaymentButton({ paymentId }: { paymentId: string }) {
  const m = useAdminMessages();
  const { errorText } = useI18n();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      pending={pending}
      onClick={() =>
        start(async () => {
          const result = await recheckPaymentAction(paymentId);
          if (result.ok) toast.info(m.recheckResult[result.data.state]);
          else toast.error(errorText(result.code));
        })
      }
    >
      {m.recheck}
    </Button>
  );
}
