# Architecture

## Structure

```text
prisma/                 schema, migrations, demo data
scripts/                local database, setup, first administrator, reconciliation
src/
├── app/                routes only: pages load data and render components
│   ├── (storefront)/   public shop, cart, checkout, legal pages
│   ├── (auth)/         login, register, password
│   ├── (account)/      customer dashboard
│   ├── admin/          admin panel
│   ├── api/            checkout, payment callback and webhook, downloads, cron
│   ├── auth/           targets of email links and Google login
│   └── dev/            simulated payment page (404 outside development)
├── components/         user interface, grouped by area; ui/ holds the primitives
├── config/             everything you change for a new business
├── features/           business logic, grouped by domain
├── i18n/               Turkish and English texts
├── lib/                infrastructure: database, payments, storage, email, security
├── schemas/            Zod schemas shared by forms and the server
└── proxy.ts            session refresh, security policy, early login redirect
tests/                  unit, integration (real PostgreSQL), e2e (browser)
```

## Rules the code follows

- **Pages do not contain business logic.** They call `src/features`.
- **The browser sends ids and quantities, never prices.** `quoteItems()` loads prices from the
  database and `calculateTotals()` is the only place where a total is computed.
- **Money is an integer in kuruş.** `src/lib/utils/money.ts` has no floating-point arithmetic.
- **Only `settlement.ts` can mark an order as paid**, and only from a result read from the provider.
- **Every Server Action and route checks the user itself.** Layouts and `proxy.ts` are conveniences.
- **External services sit behind an interface**: payments, authentication, storage and email each
  have a real and a development implementation chosen by an environment variable.
- **Queries for customer data take the user's id** and filter by it. A foreign id finds nothing.

## Checkout in one picture

```text
Browser ── POST /api/checkout ──► verify user, origin, rate limit
                                  close the customer's earlier unpaid orders
                                  ┌ transaction ───────────────────────────┐
                                  │ load products, price, validate         │
                                  │ reserve stock and coupon               │
                                  │ create order, agreements, payment      │
                                  └────────────────────────────────────────┘
                                  provider.initializePayment()
Browser ◄── payment page URL ───
Browser ── pays at iyzico ── POST callback ──► settlePayment() ──► 303 to result page
iyzico  ───────────────────── POST webhook ──► settlePayment()
cron    ───────────────────── every 5–10 min ► settlePayment()
```

Details and special cases: [payment-flow.md](payment-flow.md).

## Add another payment provider

PayTR, for example:

1. Create `src/lib/payments/paytr/` and implement the `PaymentProvider` interface from
   `src/lib/payments/types.ts`: initialize, retrieve, verify a notification, refund.
   - `retrievePayment()` must read the result from the provider, not from the browser.
   - Throw `PaymentProviderError(code, true)` whenever it is unknown whether something happened.
2. Add the name to `PaymentProviderName` and a `case` in `src/lib/payments/provider.ts`.
3. Add the name and its credentials to `src/lib/env.ts` and `.env.example`.
4. Copy the two route files in `src/app/api/payments/iyzico/` to `.../paytr/` and change the name.
5. Copy `tests/integration/iyzico-flow.test.ts` and adapt the stand-in API.

Orders, stock, refunds and the admin panel need no change. Existing payments keep using the provider
they were created with, so keep its credentials until you no longer refund them.

## Add an email or storage provider

Implement `EmailProvider` (`src/lib/email/providers.ts`) or `StorageProvider`
(`src/lib/storage/index.ts`), then add its name in `src/lib/env.ts`.

## Replace shipping or tax rules

Rewrite `src/features/orders/shipping.ts` or `tax.ts`. Both are small pure functions; cart, checkout,
emails and tests use whatever they return.

## Known limits

- **Guest checkout is not implemented.** The switch exists and stops the server if you turn it on.
- **One tax rate for the whole order.** Different VAT rates per product need a rate on the product and
  a change in `tax.ts`.
- **No product variants** such as size or colour. Create separate products for now.
- **Product texts are stored in one language.** The interface is bilingual; the catalogue is not.
- **No invoices.** Connect an e-Arşiv/e-Fatura provider before selling.
- **No return requests by customers.** They contact you and an administrator issues the refund.
- **Orders cannot be edited** and paid orders are cancelled through a refund.
- **Orders with a total of zero are refused**, for example after a 100% discount.
- **Uploads through the admin panel are limited to 4 MB**, the request limit on Vercel. Larger digital
  files go straight into the private bucket.
- **Instalments are switched off**; see [iyzico-setup.md](iyzico-setup.md#instalments).
