import { beforeEach, describe, expect, it } from "vitest";
import { recordAudit } from "@/features/admin/audit";
import { getDb } from "@/lib/database/client";
import { createProduct, createUser, resetDatabase } from "../setup/factories";

beforeEach(resetDatabase);

describe("database protection", () => {
  it("enables Row Level Security on every application table", async () => {
    const open = await getDb().$queryRaw<{ name: string }[]>`
      SELECT c.relname AS name FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
        AND c.relname <> '_prisma_migrations'`;
    expect(open).toEqual([]);
  });

  it.each(["anon", "authenticated"])(
    "gives Supabase's %s role no privilege on any table",
    async (role) => {
      const grants = await getDb().$queryRaw<{ name: string }[]>`
        SELECT table_name AS name FROM information_schema.role_table_grants
        WHERE table_schema = 'public' AND grantee = ${role}`;
      expect(grants).toEqual([]);
      await expect(
        getDb().$transaction([
          getDb().$executeRawUnsafe(`SET LOCAL ROLE ${role}`),
          getDb().$queryRaw`SELECT * FROM "users"`,
        ]),
      ).rejects.toThrow(/permission denied/);
    },
  );

  it("refuses negative stock and inconsistent coupons", async () => {
    const product = await createProduct({ stock: 1 });
    await expect(
      getDb().product.update({ where: { id: product.id }, data: { stock: { decrement: 2 } } }),
    ).rejects.toThrow();
    await expect(
      getDb().coupon.create({ data: { code: "BAD", type: "PERCENTAGE", value: 10_001 } }),
    ).rejects.toThrow();
  });

  it("keeps the audit log append-only", async () => {
    await recordAudit({ actorId: null, action: "test", entityType: "test" });
    await expect(getDb().auditLog.updateMany({ data: { action: "changed" } })).rejects.toThrow(
      /append-only/,
    );
    await expect(getDb().auditLog.deleteMany()).rejects.toThrow(/append-only/);
  });

  it("allows one default address per customer", async () => {
    const user = await createUser();
    const data = {
      userId: user.id,
      title: "A",
      fullName: "A",
      phone: "1",
      city: "A",
      district: "A",
      line1: "A",
      isDefault: true,
    };
    await getDb().address.create({ data });
    await expect(getDb().address.create({ data })).rejects.toThrow();
  });
});
