# Supabase setup

Supabase provides the database, login and file storage. Names of menus can change; the links lead to
the current documentation.

## 1. Create a project

1. Sign up at <https://supabase.com> and create a project.
2. Choose a region close to your customers and save the database password in a password manager. The
   region decides where personal data is stored, so discuss it with your KVKK adviser.

## 2. Connect the database

In the dashboard choose **Connect** and copy two connection strings into `.env`:

```env
# Transaction pooler, port 6543: used by the app
DATABASE_URL=postgresql://postgres.PROJECT:PASSWORD@HOST.pooler.supabase.com:6543/postgres
# Session pooler, port 5432: used by migrations and scripts
DIRECT_URL=postgresql://postgres.PROJECT:PASSWORD@HOST.pooler.supabase.com:5432/postgres
```

Encode special characters in the password (`@` becomes `%40`, `#` becomes `%23`).

**Encryption.** Under Database settings → **SSL Configuration**, download the certificate and turn on
_Enforce SSL_. Put the content of the file into `DATABASE_CA_CERT`. On Vercel paste it with its line
breaks; in a `.env` file write it on one line with `\n` between the lines, in double quotes. Leave
`sslmode` out of `DATABASE_URL` when you use the certificate.
[Documentation](https://supabase.com/docs/guides/platform/ssl-enforcement)

Check the connection, then create the tables:

```bash
npm run db:check
npm run db:deploy
```

`db:check` names the faulty line in `.env` without printing passwords. `db:deploy` succeeding does not prove
that the certificate is right: Prisma's migration tool does not use `DATABASE_CA_CERT`.

The migration also turns on Row Level Security for every table and removes the access rights of
Supabase's public API roles. The browser cannot read these tables; only your server can. Check it in
the dashboard under **Advisors → Security**. You can also switch the Data API off completely, since
this project does not use it.

## 3. Configure login

Copy from **Project Settings → API Keys**:

```env
AUTH_PROVIDER=supabase
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

`SUPABASE_SECRET_KEY` bypasses all access rules. It is used on the server for two things: private file
storage, and deleting the login when a customer closes their account.

In the dashboard under **Authentication**:

1. **Sign In / Providers → Email**: keep **Confirm email on**. Without it anyone can register with
   someone else's address, and `admin:grant` trusts email addresses.
2. Set the minimum password length to **10** (the form asks for 10 as well) and turn on protection
   against leaked passwords if your plan has it.
3. **URL Configuration**: set _Site URL_ to your `APP_URL` and add these redirect URLs:

   ```text
   http://localhost:3000/auth/confirm**
   http://localhost:3000/auth/callback**
   https://YOUR-DOMAIN/auth/confirm**
   https://YOUR-DOMAIN/auth/callback**
   ```

## 4. Emails

**To start testing you can skip this step.** The standard templates work: the link in the email leads
back to `/auth/confirm`. Two things to know while you use Supabase's own email service:

- It delivers only to members of your Supabase organisation and sends 2 emails per hour. Register with
  the address of your Supabase account. For more test customers use **Authentication → Users → Add user →
  Create new user** and tick **Auto Confirm User**.
- Open the link in the **same browser** you registered with.

**Before launch** configure custom SMTP under **Authentication → Emails → SMTP Settings** (Resend offers
it). Free projects created since June 2026 can edit the templates only after that. Then change the link in
two templates, so links also work on another device:

- **Confirm signup**

  ```html
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">E-postamı onayla</a>
  ```

- **Reset password**

  ```html
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Şifremi yenile</a>
  ```

Documentation: [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

## 5. Rate limits

This application limits logins, registrations and password resets per address (see
[security.md](security.md#rate-limits)). Supabase has its own limits under **Authentication → Rate
Limits**.

All login requests reach Supabase from your server, so Supabase counts them **under your server's IP
address**, shared by all customers. Watch the logs for `over_request_rate_limit` and raise the limits
before a campaign. Supabase can also use the visitor's address through
[IP address forwarding](https://supabase.com/docs/guides/auth/rate-limits/ip-forwarding); that needs
the secret key on login requests and is not implemented here.

Write down the values you choose:

| Limit                 | Value | Date |
| --------------------- | ----- | ---- |
| Emails per hour       |       |      |
| Sign-ups and sign-ins |       |      |
| Token refreshes       |       |      |
| Token verifications   |       |      |

## 6. File storage

Create two buckets under **Storage**:

| Bucket             | Public  | Limits                                                |
| ------------------ | ------- | ----------------------------------------------------- |
| `product-images`   | **Yes** | 4 MB; `image/jpeg, image/png, image/webp, image/avif` |
| `digital-products` | **No**  | As large as your files need                           |

Do not add storage policies. The server uses the secret key, and without policies nobody else can write
or list files. Then set `STORAGE_PROVIDER=supabase`.

**Digital files above 4 MB:** upload them to `digital-products` in the dashboard and type the path, for
example `guides/photo-guide.pdf`, into **Dosya yolu** in the product form. Customers receive a link that
expires after 60 seconds (`commerce.ts` → `downloads.signedUrlSeconds`).

## 7. Google login (optional)

1. In the [Google Cloud console](https://console.cloud.google.com) create an OAuth client of type _Web
   application_. Its redirect URI is shown in Supabase under **Providers → Google**.
2. Enter the client id and secret in Supabase.
3. Set `features.googleLogin: true` in `src/config/site.ts`.

## 8. First administrator

There is no default administrator and no way to become one through the website.

1. Register in the shop, confirm the email and log in once.
2. On your computer, with `DIRECT_URL` and `AUTH_PROVIDER=supabase` of the target project in `.env`:

   ```bash
   npm run admin:grant -- you@example.com
   ```

   The output names the database host, so you can see which project you changed. Take the role away
   with `npm run admin:grant -- you@example.com --revoke`. Both are written to the activity log.
