# Security

This is a careful starting point, not a certified product. **No independent review or penetration test has
been done, and nothing here makes a shop PCI DSS or KVKK compliant by itself.**

## What is in place

| Risk                           | Protection                                                                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Changed prices or totals       | The browser sends ids and quantities. Prices come from the database; the total is compared with what the customer saw            |
| Forged "paid" status           | Only a signed result read from iyzico counts, and every reference must match                                                     |
| Forged webhooks                | HMAC signature, checked in constant time. Unsigned messages are refused. A webhook never sets a status, it only starts a lookup  |
| Double processing              | Row locks, unique keys, one event record per notification                                                                        |
| Overselling                    | Conditional updates plus a database constraint                                                                                   |
| Unauthorised or double refunds | Administrator check with the auth server, amount claimed under a lock, one key per dialog, unknown results block further refunds |
| Reading other customers' data  | Every query filters by the verified user. Foreign ids look like missing ones                                                     |
| Becoming administrator         | The role exists only in the database and changes only through a command with database access                                     |
| Stolen or guessed sessions     | Supabase cookies refreshed on the server; `getClaims()` checks the signature; admin requests ask the auth server again           |
| Password handling              | Supabase only. The application never stores a password                                                                           |
| CSRF                           | Same-origin check in Server Actions and in `/api/checkout`; `SameSite=Lax` cookies                                               |
| XSS                            | React escaping, a lint rule against raw HTML, Content Security Policy with a nonce per request                                   |
| SQL injection                  | Prisma and parameterised queries                                                                                                 |
| Open redirects                 | `next` accepts paths on this site only                                                                                           |
| Malicious uploads              | Administrators only, 4 MB, type detected from the content, no SVG, random file names                                             |
| Leaked digital files           | Private bucket, ownership check, links valid for 60 seconds                                                                      |
| Direct access through Supabase | Row Level Security and revoked privileges on every table                                                                         |
| Secrets in logs                | Log fields that look like credentials, card or personal data are removed; database error texts are not logged                    |
| Mock services in production    | Refused at startup by `NODE_ENV`, `APP_MODE` and `VERCEL_ENV`, and again in every mock function                                  |
| Unencrypted database traffic   | Production does not start without TLS for a remote database                                                                      |

## Rate limits

Counters live in PostgreSQL, so they hold across all server instances without extra services. Values are in
`src/lib/security/rate-limit.ts`.

| Action           | Limit                                   |
| ---------------- | --------------------------------------- |
| Login            | 10 per 15 minutes, per IP and per email |
| Registration     | 5 per hour, per IP                      |
| Password reset   | 5 per hour, per IP and per email        |
| Checkout         | 10 per 10 minutes, per customer         |
| Discount codes   | 15 per 10 minutes, per customer         |
| Downloads        | 30 per hour, per customer               |
| Payment callback | 60 per minute, per IP                   |
| Webhook          | 300 per minute, per IP                  |
| Refunds, uploads | 30 and 60 per hour, per administrator   |

Limits per IP are only as good as the address. The default header, `x-forwarded-for`, is right on Vercel,
which overwrites what visitors send. **Behind another proxy** set `CLIENT_IP_HEADER` to a header that proxy
controls, or visitors can invent addresses. Large attacks need a firewall in front of the application.

## Still open before you accept real money

- [ ] Independent security review, especially of checkout, refunds and login
- [ ] Sandbox tests of iyzico, including the webhook signature
- [ ] Two-factor login for administrators. Supabase supports it; it is **not** implemented here
- [ ] Alerts for `payment.mismatch`, `refund.provider_error`, `webhook.rejected` and failed cron runs
- [ ] A firewall and bot protection on your host
- [ ] Database backups and a tested restore
- [ ] A plan for leaked keys: who rotates what, and how fast
- [ ] Your PCI DSS duties with a hosted payment page: ask iyzico or your bank
- [ ] KVKK: register, notices, processor agreements, transfers abroad, retention periods

## Known compromises

- `style-src` allows inline styles because the dialog and toast libraries need them. Scripts are strict.
- The Content Security Policy needs a nonce per request, so pages are rendered per request and not cached.
- Any administrator can do everything. There are no finer roles.
- Dependencies are pinned through `package-lock.json`. Two transitive packages are overridden in
  `package.json` because of published advisories; remove the overrides when Prisma updates them.

## Reporting a problem

Add your own contact address here before you publish the repository.
