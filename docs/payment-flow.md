# Payment flow

## Principles

1. A browser redirect is only a hint. Opening the success page changes nothing.
2. The result is always read from the provider with the stored token.
3. A payment counts only if token, payment attempt, order, currency, amount and provider reference all
   match, and the provider's risk check approved it.
4. Every step can run twice, at the same time or in the wrong order without harm.

## Statuses

| Event                         | Order                                   | Payment              | Stock       |
| ----------------------------- | --------------------------------------- | -------------------- | ----------- |
| Checkout started              | `PENDING`                               | `PENDING`            | Reserved    |
| Payment page opened           | `PENDING`                               | `PROCESSING`         | Reserved    |
| Paid                          | `CONFIRMED` (digital only: `COMPLETED`) | `SUCCEEDED`          | Sold        |
| Declined or rejected as fraud | `CANCELLED`                             | `FAILED`             | Returned    |
| Expired unpaid                | `CANCELLED`                             | `CANCELLED`          | Returned    |
| Being prepared, shipped       | `PROCESSING`                            | `SUCCEEDED`          | Sold        |
| Delivered                     | `COMPLETED`                             | `SUCCEEDED`          | Sold        |
| Partial refund                | unchanged                               | `PARTIALLY_REFUNDED` | Sold        |
| Full refund before shipping   | `CANCELLED`                             | `REFUNDED`           | Your choice |
| Full refund after shipping    | unchanged                               | `REFUNDED`           | Your choice |

## Who triggers settlement

`settlePayment()` in `src/features/payments/settlement.ts` is called by the customer's return
(callback), the provider's webhook, the scheduled job, the success page while it waits, and the
"check again" button in the admin panel. It asks the provider, then locks the order and the payment and
checks their current state before it changes anything.

## Special cases

| Case                                         | What happens                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Double click, repeated request               | The form sends one key per attempt. The same key returns the same order.                                                       |
| Two customers want the last item             | Stock is taken with a conditional update. One succeeds, the other is told there is not enough stock.                           |
| Customer goes back and starts again          | The earlier unpaid order is checked at the provider and closed first, so it does not block their own stock.                    |
| Price changes during checkout                | Checkout stops and shows the new total. The customer confirms again.                                                           |
| Browser closed after paying                  | The webhook or the scheduled job confirms the order.                                                                           |
| Provider not reachable                       | Nothing is decided. The order stays pending and is checked again. After 24 hours without an answer its stock is released.      |
| Fraud review (`fraudStatus` 0)               | The order waits, stock stays reserved, nothing is delivered. The scheduled job keeps asking.                                   |
| **Payment arrives after the order expired**  | The stock is taken again and the order is confirmed. If nothing is left, the order is flagged and an administrator refunds it. |
| Success after an earlier decline             | Handled like a late payment.                                                                                                   |
| Two payments for one order                   | The second is flagged for a refund. Refunding it does not touch the order.                                                     |
| Amount, currency or reference does not match | The order is **not** confirmed. It is flagged and logged.                                                                      |

Flagged orders appear in red on the admin dashboard with an explanation.

## Refunds and digital products

- **Full refund:** access to the digital products of that order ends at once. Files that were already
  downloaded cannot be taken back.
- **Partial refund:** access stays. To end it, refund the rest.
- Stock returns only on a full refund, and only if you tick the box.

## Emails

Emails are written to a queue table in the same transaction as the change they report, with a unique key
per event. Repeated notifications therefore cannot send a second email. They are sent right after the
response; the scheduled job retries failures up to five times.

## The scheduled job

`GET /api/cron/reconcile` with `Authorization: Bearer CRON_SECRET`, every 5 to 10 minutes. It asks for
open results, closes expired orders, retries emails and cleans up rate-limit counters. By hand:

```bash
npm run payments:reconcile
```

Without it, the stock of abandoned orders is released only when someone checks out the same product, and
missed notifications are noticed only when the customer opens the success page.
