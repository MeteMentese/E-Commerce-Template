# Configuration

## Rebrand the shop

| What                                       | Where                                                     |
| ------------------------------------------ | --------------------------------------------------------- |
| Name, description                          | `src/config/site.ts` → `name`, `description`              |
| Logo                                       | Put a file in `public/`, set `logo.src`, width, height    |
| Browser icon                               | `src/app/icon.svg`                                        |
| Home page heading, text and image          | `site.ts` → `home`                                        |
| About page                                 | `site.ts` → `about`                                       |
| Navigation and footer links                | `site.ts` → `navigation`                                  |
| Company and contact details                | `site.ts` → `contact`                                     |
| Social media links                         | `site.ts` → `social`: `{ label: "Instagram", href: "…" }` |
| Default language, number formats, timezone | `site.ts` → `defaultLocale`, `locales`, `timeZone`        |
| Colours, corner radius, typeface           | `src/app/globals.css` → `:root` and `.dark`               |
| Interface texts                            | `src/i18n/messages/tr.ts`, `en.ts`, `admin.ts`            |
| Email texts and layout                     | `src/lib/email/templates.ts`                              |
| Products, categories, codes                | Admin panel                                               |

**Typeface.** Install another [Fontsource](https://fontsource.org) package, change the `@import` and
the two `--font-*` tokens. Check that it draws **₺** correctly and has ğ, ş, ı and İ: some popular
fonts show ₺ as a pound-like sign.

**Images.** Demo images are transparent SVG files that stand on the shelf line. Photos fill the whole
frame. Square photos of at least 1200 × 1200 pixels work best.

**Components.** `components.json` is set up, so `npx shadcn@latest add tabs` works. The primitives in
`src/components/ui` were written by hand to shadcn/ui conventions, so review the changes before you
let the tool overwrite one of them.

## Features

`src/config/site.ts` → `features`. Each switch is enforced on the server, not only hidden.

| Switch             | When it is off                                                            |
| ------------------ | ------------------------------------------------------------------------- |
| `physicalProducts` | Physical products disappear from the shop and cannot be bought or created |
| `digitalProducts`  | The same for digital products; the downloads page is closed               |
| `shoppingCart`     | No cart page; the server refuses cart changes; "Buy now" still works      |
| `coupons`          | No code field; codes are refused at checkout; the admin page is closed    |
| `shipping`         | No shipping address and no shipping charge                                |
| `productSearch`    | No search box; the search parameter is ignored                            |
| `googleLogin`      | No Google button; the action and callback are refused                     |
| `guestCheckout`    | Not implemented. `true` stops the server at startup                       |

## Prices, shipping and tax

`src/config/commerce.ts`. **All values are demonstration values.** Have the tax settings confirmed by
your accountant.

| Setting                       | Demo value | Meaning                                                        |
| ----------------------------- | ---------- | -------------------------------------------------------------- |
| `shipping.flatRateMinor`      | 7 990      | ₺79.90 for any order with a physical product                   |
| `shipping.freeFromMinor`      | 100 000    | Free from ₺1,000 after discounts. `null` turns this off        |
| `tax.mode`                    | `included` | Prices contain VAT. `excluded` adds it on top. `none` hides it |
| `tax.rateBps`                 | 2 000      | 20%. Applied to products and shipping together                 |
| `limits.maxQuantityPerItem`   | 10         | Per product and order. Digital products: always 1              |
| `limits.minOrderTotalMinor`   | 100        | Smaller totals are refused                                     |
| `checkout.reservationMinutes` | 40         | How long stock is held for an unpaid order                     |

Order of calculation: subtotal → discount → shipping (threshold checked after the discount) → tax.

**Another currency.** Change `currency` in `site.ts`, and check that your iyzico account supports it.
Amounts are assumed to have two decimals. Products saved in the old currency disappear from the shop
until you save them again.

## Legal texts

`src/config/legal.ts`. Every document is marked `isPlaceholder: true` and shows a warning. After legal
review replace the sections, set `isPlaceholder: false` and change `version`. Each order stores which
version the customer accepted, when, and a hash of the exact text. Keep old versions in Git: the hash
proves which text was shown only if you can still produce that text.

## Environment variables

`.env.example` documents each variable. The server validates them at startup and lists every problem.

| Variable                                                                  | Needed              | Visible to the browser |
| ------------------------------------------------------------------------- | ------------------- | ---------------------- |
| `APP_MODE`, `APP_URL`                                                     | Always              | No                     |
| `HASH_SECRET`                                                             | Always              | **Secret**             |
| `DATABASE_URL`                                                            | Always              | **Secret**             |
| `DIRECT_URL`                                                              | Migrations, scripts | **Secret**             |
| `DATABASE_CA_CERT`                                                        | Production          | No                     |
| `DATABASE_POOL_MAX`                                                       | Optional (5)        | No                     |
| `AUTH_PROVIDER`, `PAYMENT_PROVIDER`, `STORAGE_PROVIDER`, `EMAIL_PROVIDER` | Always              | No                     |
| `ALLOW_MOCK_SERVICES`                                                     | Development only    | No                     |
| `NEXT_PUBLIC_SUPABASE_URL`                                                | With Supabase       | Yes                    |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`                                    | With Supabase Auth  | Yes                    |
| `SUPABASE_SECRET_KEY`                                                     | With Supabase       | **Secret**             |
| `SUPABASE_PUBLIC_BUCKET`, `SUPABASE_PRIVATE_BUCKET`                       | Optional            | No                     |
| `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`                                     | With iyzico         | **Secret**             |
| `IYZICO_BASE_URL`                                                         | With iyzico         | No                     |
| `IYZICO_DEFAULT_IDENTITY_NUMBER`                                          | Optional            | No                     |
| `RESEND_API_KEY`                                                          | With Resend         | **Secret**             |
| `EMAIL_FROM`                                                              | With Resend         | No                     |
| `CRON_SECRET`                                                             | Production          | **Secret**             |
| `CLIENT_IP_HEADER`                                                        | Optional            | No                     |

Set `NEXT_PUBLIC_SUPABASE_URL` before the build too: it decides from where images may be loaded.

## Reuse the template for a new business

1. On GitHub open the repository settings and tick **Template repository**. For each shop choose
   **Use this template → Create a new repository**.
2. Create a **separate** Supabase project and iyzico credentials per shop. Never share a database.
3. Work through the "Rebrand the shop" table above.
4. Set prices, tax and shipping in `commerce.ts` and switch off features you do not need.
5. Replace the images in `public/demo` and the products in `prisma/seed.ts`, or enter products in the
   admin panel.
6. Follow [production-checklist.md](production-checklist.md).
