# Production checklist

Everything that only you can do, in a sensible order.

## 1. Try it locally

- [ ] `npm install`, `npm run setup`, `npm run dev:local`
- [ ] Buy something with a successful, a declined and a reviewed payment
- [ ] Log in as administrator, ship an order, refund an order
- [ ] `npm test` and `npm run test:e2e` pass

## 2. Make it yours

- [ ] Name, logo, icon, colours and home page ([configuration.md](configuration.md))
- [ ] Company details in `site.ts` → `contact`. The values included are placeholders in square brackets
- [ ] About page
- [ ] Shipping price, VAT mode and rate, limits in `commerce.ts`, **confirmed by your accountant**
- [ ] Switch off features you do not need

## 3. Legal, with a lawyer

- [ ] Privacy policy, KVKK notice, terms of use, refund policy
- [ ] Preliminary information form and distance sales agreement, including order details
- [ ] Right of withdrawal and its exceptions for digital products
- [ ] Commercial website duties such as ETBİS registration and mandatory company details
- [ ] Cookie rules. The shop sets only session, language and login cookies; analytics would change that
- [ ] For each text: `isPlaceholder: false` and a new `version` in `legal.ts`
- [ ] Invoicing (e-Arşiv/e-Fatura): choose and connect a provider

## 4. Supabase

- [ ] Project created, password stored safely
- [ ] `DATABASE_URL`, `DIRECT_URL`, `DATABASE_CA_CERT`; _Enforce SSL_ is on
- [ ] `npm run db:deploy`; Security Advisor shows no exposed tables
- [ ] Email confirmation is on; password length is 10
- [ ] Site URL, redirect URLs and both email templates
- [ ] Custom SMTP
- [ ] Rate limits chosen and written down
- [ ] Buckets `product-images` (public) and `digital-products` (private)
- [ ] Backups are on, and you have restored one as a test

## 5. iyzico

- [ ] Sandbox account and keys
- [ ] Successful, declined and fraud test cards; partial and full refund
- [ ] Browser closed after paying: the order still confirms
- [ ] Webhook address entered and **X-IYZ-SIGNATURE-V3 enabled by iyzico**; log shows no
      `webhook.rejected`
- [ ] Identity number question settled with iyzico
- [ ] Merchant application approved, live keys received

## 6. Email

- [ ] Resend domain verified, key created
- [ ] Confirmation, order, shipping and refund emails arrive and are not marked as spam

## 7. Deploy

- [ ] All production variables set; `APP_MODE=production`; no `ALLOW_MOCK_SERVICES`
- [ ] The scheduled job runs every 5–10 minutes and answers 200
- [ ] First administrator created with `npm run admin:grant`
- [ ] Demo products and codes are not in the production database

## 8. Before the first real customer

- [ ] The open points in [security.md](security.md#still-open-before-you-accept-real-money)
- [ ] No orange banner and no "Taslak metin" anywhere
- [ ] Live iyzico address and keys; the live webhook is configured
- [ ] One real purchase and refund with your own card
- [ ] Alerts and someone who reads them
