# Deployment

These steps are for Vercel. Any host that runs Node.js 22.12 or newer works with `npm run build` and
`npm start`. Nothing deploys automatically.

## 1. Before the first deployment

Finish [supabase-setup.md](supabase-setup.md) and apply the migrations from your computer:

```bash
npm run db:deploy
```

## 2. Create the Vercel project

1. Push the repository to a **private** GitHub repository.
2. In Vercel choose **Add New → Project** and import it. The defaults for Next.js are right.
3. Add the variables below for **Production** before you deploy.

```env
APP_MODE=production
APP_URL=https://YOUR-DOMAIN
HASH_SECRET=            # node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
CRON_SECRET=            # generate another one
DATABASE_URL=           # transaction pooler, port 6543
DATABASE_CA_CERT=       # content of the Supabase certificate
AUTH_PROVIDER=supabase
STORAGE_PROVIDER=supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
PAYMENT_PROVIDER=iyzico
IYZICO_API_KEY=
IYZICO_SECRET_KEY=
IYZICO_BASE_URL=        # start with the sandbox address
EMAIL_PROVIDER=resend
RESEND_API_KEY=
EMAIL_FROM="Mağaza <siparis@YOUR-DOMAIN>"
```

Do not set `ALLOW_MOCK_SERVICES`. `DIRECT_URL` stays on your computer.

4. Choose a function region close to your database.
5. Deploy, connect your domain, and make sure `APP_URL` is exactly the final address.

If a value is missing the log lists every problem and the server does not start.

## 3. Scheduled job

Open payments must be checked every few minutes; [payment-flow.md](payment-flow.md#the-scheduled-job)
explains why. No `vercel.json` is included because the right setup depends on your plan.

**Vercel Pro:** add `vercel.json`:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "crons": [{ "path": "/api/cron/reconcile", "schedule": "*/10 * * * *" }]
}
```

Vercel sends `CRON_SECRET` by itself.

**Vercel Hobby** runs cron jobs once a day and a more frequent one makes the deployment fail. Use an
external scheduler that can send a header:

```text
GET https://YOUR-DOMAIN/api/cron/reconcile
Authorization: Bearer YOUR_CRON_SECRET
```

Check your plan's terms as well: a shop is commercial use.
[Limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)

## 4. Email

1. Create a [Resend](https://resend.com) account and verify your domain with the DNS records it shows.
2. Create an API key that may only send, and set `RESEND_API_KEY` and `EMAIL_FROM`.
3. Use the same account as custom SMTP in Supabase for confirmation and password emails.
4. Place a test order. Failed emails are listed in the `email_messages` table with the reason.

## Preview with the sandbox

Preview deployments run a production build, so they need real services as well: a **second** Supabase
project and iyzico **sandbox** keys. Set `APP_MODE=production` and an `APP_URL` that matches a stable
preview domain. The banner tells visitors that only test cards work.

## Updates

1. Merge only when CI is green.
2. Run `npm run db:deploy` **before** deploying code that needs a new column.
3. After the deployment open `/api/health`; it answers `{"ok":true}` when the database is reachable.

## Continuous integration

`.github/workflows/ci.yml` runs formatting, lint, types, all tests, migrations on an empty PostgreSQL and a
build. It needs no secrets.
