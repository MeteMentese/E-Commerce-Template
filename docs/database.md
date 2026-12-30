# Database

PostgreSQL through Prisma 7. The schema is `prisma/schema.prisma`.

## Model

| Area    | Tables                                                                        |
| ------- | ----------------------------------------------------------------------------- |
| People  | `users`, `addresses`                                                          |
| Catalog | `categories`, `products`, `product_images`                                    |
| Cart    | `carts`, `cart_items`                                                         |
| Orders  | `orders`, `order_items`, `order_agreements`, `stock_reservations`             |
| Money   | `payments`, `refunds`, `coupons`, `coupon_redemptions`, `webhook_events`      |
| Digital | `entitlements`                                                                |
| System  | `audit_logs`, `email_messages`, `rate_limit_buckets`, `mock_payment_sessions` |

- **Money** is stored as whole kuruş next to its currency.
- **`users.auth_id`** is the id from Supabase Auth. There is no password column. There is also no foreign
  key to `auth.users`, so deleting a login can never delete financial records.
- **`products.stock`** is what can still be sold. Units held for unpaid orders are already subtracted and
  listed in `stock_reservations`.
- **Order items and addresses are copies.** Editing a product never changes an old order.
- **Deleting is restricted** for everything connected to money. Products are archived.
- **`mock_payment_sessions`** is used by the simulated payment page only and stays empty in production.

Rules the database enforces itself: stock and amounts are never negative, order totals add up, refunds
never exceed the payment, a provider reference is used once, each customer has one default address, and the
activity log cannot be changed or deleted.

## Migrations

```bash
npm run db:migrate   # after changing schema.prisma: creates and applies a migration locally
npm run db:deploy    # applies existing migrations, for example to Supabase
```

`20261227000100_integrity_and_access` is hand-written SQL that Prisma cannot generate. Keep it when you
regenerate migrations. **New tables** need this line in their migration, and a test fails if you forget:

```sql
ALTER TABLE "new_table" ENABLE ROW LEVEL SECURITY;
```

`db:migrate` compares with a temporary database. On Supabase, develop against the local database and use
only `db:deploy` on the project.

## Connections

| Variable       | Used by             | Supabase endpoint             |
| -------------- | ------------------- | ----------------------------- |
| `DATABASE_URL` | The application     | Transaction pooler, port 6543 |
| `DIRECT_URL`   | Migrations, scripts | Session pooler, port 5432     |

Prisma 7 no longer has a `directUrl` in the schema; `prisma.config.ts` picks the variable instead.

## Access

The tables are private to your server. Row Level Security is on without policies, and Supabase's `anon` and
`authenticated` roles have no privileges. The application connects as the owner of the tables, which is not
subject to these rules, so **the application's own checks protect one customer from another**.

## Data retention

Closing an account anonymises the profile and deletes addresses and the cart. Orders keep the name, email,
phone and address they were placed with. Decide with your advisers how long you must keep them, and delete or
anonymise older ones; no automatic deletion is included.
