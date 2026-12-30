-- Rules Prisma's schema language cannot express. Hand-written. Keep them when
-- you squash or regenerate migrations.

-- 1. Integrity -------------------------------------------------------------

ALTER TABLE "products"
  ADD CONSTRAINT "products_price_non_negative" CHECK ("price_minor" >= 0),
  ADD CONSTRAINT "products_compare_at_valid" CHECK ("compare_at_minor" IS NULL OR "compare_at_minor" >= 0),
  ADD CONSTRAINT "products_stock_non_negative" CHECK ("stock" >= 0);

ALTER TABLE "cart_items"
  ADD CONSTRAINT "cart_items_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_amounts_valid" CHECK (
    "subtotal_minor" >= 0
    AND "discount_minor" >= 0
    AND "discount_minor" <= "subtotal_minor"
    AND "shipping_minor" >= 0
    AND "tax_minor" >= 0
    AND "total_minor" = "subtotal_minor" - "discount_minor" + "shipping_minor"
      + CASE WHEN "tax_included" THEN 0 ELSE "tax_minor" END
  );

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_amounts_valid" CHECK (
    "quantity" > 0
    AND "unit_price_minor" >= 0
    AND "subtotal_minor" = "unit_price_minor" * "quantity"
    AND "discount_minor" BETWEEN 0 AND "subtotal_minor"
    AND "total_minor" = "subtotal_minor" - "discount_minor"
  );

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive" CHECK ("amount_minor" > 0),
  ADD CONSTRAINT "payments_refund_within_amount" CHECK ("refunded_minor" BETWEEN 0 AND "amount_minor");

ALTER TABLE "refunds"
  ADD CONSTRAINT "refunds_amount_positive" CHECK ("amount_minor" > 0);

ALTER TABLE "coupons"
  ADD CONSTRAINT "coupons_value_valid" CHECK (
    "value" > 0 AND ("type" <> 'PERCENTAGE' OR "value" <= 10000)
  ),
  ADD CONSTRAINT "coupons_usage_valid" CHECK (
    "used_count" >= 0 AND ("usage_limit" IS NULL OR "used_count" <= "usage_limit")
  );

-- One default address per customer.
CREATE UNIQUE INDEX "addresses_one_default_per_user" ON "addresses" ("user_id") WHERE "is_default";

-- 2. Append-only audit log ---------------------------------------------------

CREATE FUNCTION "reject_audit_log_change"() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$;

CREATE TRIGGER "audit_logs_append_only"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "reject_audit_log_change"();

-- 3. Keep application tables out of Supabase's Data API ----------------------
-- The browser never queries these tables. Only the server does, as the table
-- owner. Two independent layers block the public API roles:
--   a) Row Level Security is on with no policies, so every row is denied.
--   b) Privileges are revoked, including defaults for tables added later.
-- The table owner bypasses RLS, so Prisma keeps working. Tables created by
-- future migrations must enable RLS too (tests/integration/database.test.ts
-- fails if one is missed).

DO $$
DECLARE
  item record;
BEGIN
  FOR item IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = current_schema()
      AND c.relkind = 'r'
      AND c.relname <> '_prisma_migrations'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', item.relname);
  END LOOP;
END;
$$;

DO $$
DECLARE
  api_role text;
BEGIN
  -- These roles exist on Supabase and not on plain PostgreSQL.
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', current_schema(), api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', current_schema(), api_role);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM %I', current_schema(), api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM %I', current_schema(), api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM %I', current_schema(), api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON FUNCTIONS FROM %I', current_schema(), api_role);
    END IF;
  END LOOP;
END;
$$;
