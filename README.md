# Commerce Starter

A reusable full-stack e-commerce foundation for shops in Türkiye: catalogue, cart, checkout,
iyzico payments, customer accounts, digital downloads and an admin panel. It sells physical and
digital products as one-time purchases. There are no subscriptions.

Everything runs on your computer with simulated payments before you open a single account.

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui conventions on
Radix, Prisma 7, PostgreSQL (Supabase), Supabase Auth, Zod, React Hook Form, Vitest, Playwright.

## Start in three commands

You need [Node.js](https://nodejs.org) 22.12 or newer. You do not need Docker or PostgreSQL.

```bash
npm install
npm run setup       # creates .env, a local database and demo products
npm run dev:local   # starts the database and the shop
```

Open <http://localhost:3000>. On the login page choose **Müşteri olarak gir** (customer) or
**Yönetici olarak gir** (administrator). The admin panel is at <http://localhost:3000/admin>.

At checkout you land on a simulated payment page where you choose the result: successful, declined
or held for review. Emails are saved as HTML files in `.data/emails`. Discount codes to try:
`HOSGELDIN10` and `100TL`.

> **Windows:** run the commands in a normal terminal, not "as administrator". PostgreSQL refuses to
> run with administrator rights.

## Development mode

| Service  | In development (`.env`)  | In production               |
| -------- | ------------------------ | --------------------------- |
| Login    | `AUTH_PROVIDER=mock`     | `AUTH_PROVIDER=supabase`    |
| Payments | `PAYMENT_PROVIDER=mock`  | `PAYMENT_PROVIDER=iyzico`   |
| Files    | `STORAGE_PROVIDER=local` | `STORAGE_PROVIDER=supabase` |
| Email    | `EMAIL_PROVIDER=console` | `EMAIL_PROVIDER=resend`     |

Simulated services need `ALLOW_MOCK_SERVICES=true`, a localhost address and a local database. A
production build refuses to start with any of them, and a missing credential is always an error,
never a silent fallback. You can switch one service at a time, for example real Supabase login with
simulated payments. As long as login or payments are simulated, the database must be the local one.

## Commands

| Command                      | What it does                                                       |
| ---------------------------- | ------------------------------------------------------------------ |
| `npm run setup`              | First-time local setup. Safe to repeat.                            |
| `npm run dev:local`          | Local database and development server                              |
| `npm run dev`                | Development server only, for a database you run yourself           |
| `npm run build` / `start`    | Production build and server                                        |
| `npm run lint` / `typecheck` | ESLint, TypeScript                                                 |
| `npm run format`             | Prettier                                                           |
| `npm test`                   | Unit and integration tests (starts a throwaway PostgreSQL)         |
| `npm run test:e2e`           | Browser tests. First run `npx playwright install chromium`         |
| `npm run db:migrate`         | Create a migration after changing `prisma/schema.prisma`           |
| `npm run db:check`           | Test the database addresses and certificate in `.env`              |
| `npm run db:deploy`          | Apply migrations to the database in `DIRECT_URL`                   |
| `npm run db:seed`            | Add demo products. Refused when `APP_MODE=production`              |
| `npm run db:studio`          | Browse the database                                                |
| `npm run admin:grant`        | Make an account an administrator: `npm run admin:grant -- a@b.com` |
| `npm run payments:reconcile` | Check open payments and expire unpaid orders                       |

Stop `npm run dev` before `npm run test:e2e`: Next.js allows one development server per folder.

## Make it your shop

1. `src/config/site.ts`: name, logo, languages, navigation, contact details, home page text, and
   switches for features.
2. `src/app/globals.css`: colours, corner radius and typeface as design tokens.
3. `src/config/commerce.ts`: shipping price, VAT and limits.
4. `src/config/legal.ts`: legal texts. **The texts included are outlines, not legal documents.**
5. `src/i18n/messages`: every word of the interface in Turkish and English.

The full guide is in [docs/configuration.md](docs/configuration.md).

## Go live

Follow [docs/production-checklist.md](docs/production-checklist.md) from top to bottom.

| Guide                                                   | Contents                                            |
| ------------------------------------------------------- | --------------------------------------------------- |
| [architecture.md](docs/architecture.md)                 | Structure, rules, how to extend                     |
| [configuration.md](docs/configuration.md)               | Every setting, rebranding, reuse for a new business |
| [supabase-setup.md](docs/supabase-setup.md)             | Database, login, file storage, first administrator  |
| [iyzico-setup.md](docs/iyzico-setup.md)                 | Sandbox, credentials, callback, webhook, going live |
| [payment-flow.md](docs/payment-flow.md)                 | What happens to an order, and every special case    |
| [database.md](docs/database.md)                         | Data model, migrations, access rules                |
| [security.md](docs/security.md)                         | Protections in place and what is still open         |
| [deployment.md](docs/deployment.md)                     | Vercel, scheduled job, email                        |
| [production-checklist.md](docs/production-checklist.md) | Everything you must do by hand                      |

## Status

Login, payments and file storage have been tested with simulated services and with a stand-in for
iyzico's API. They have **not** been tested against a real Supabase project, iyzico account or Resend
account, because that needs your credentials. Known limits are listed in
[docs/architecture.md](docs/architecture.md#known-limits).
