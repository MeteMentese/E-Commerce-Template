import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserModel } from "@/generated/prisma/models";
import {
  refundAction,
  saveCouponAction,
  saveProductAction,
  setProductStatusAction,
  updateFulfillmentAction,
} from "@/features/admin/actions";
import { decodeMockSession, encodeMockSession } from "@/features/auth/mock";
import { requireAdmin, requireUser, resolveUser } from "@/features/auth/session";
import { addToCartAction } from "@/features/cart/actions";
import { openDownload } from "@/features/orders/downloads";
import { getOrderForUser, getOrderStatusForUser } from "@/features/orders/queries";
import { settlePayment } from "@/features/payments/settlement";
import { deleteAccount, deleteAddress, saveAddress } from "@/features/users/service";
import { getDb } from "@/lib/database/client";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import type { ProductFormInput } from "@/schemas/admin";
import {
  createProduct,
  createUser,
  getOrder,
  payOrder,
  placeOrder,
  resetDatabase,
} from "../setup/factories";

// Everything below runs for real except who is signed in and Next's request API.
const session = vi.hoisted(() => ({
  identity: null as null | { provider: "MOCK" | "SUPABASE"; authId: string; email: string },
}));
vi.mock("react", async (original) => ({
  ...(await original<object>()),
  cache: <T>(work: T) => work,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/features/auth/gateway", () => ({
  getAuthGateway: () => ({
    getIdentity: async () => session.identity && { ...session.identity, name: "" },
    deleteIdentity: async () => {},
  }),
}));

function signInAs(user: UserModel | null) {
  session.identity = user && {
    provider: user.authProvider,
    authId: user.authId,
    email: user.email,
  };
}

beforeEach(async () => {
  signInAs(null);
  await resetDatabase();
});

const address = {
  title: "Ev",
  fullName: "Deniz Yılmaz",
  phone: "+905320000000",
  city: "İzmir",
  district: "Konak",
  neighborhood: "",
  line1: "Kordon 1",
  postalCode: "",
  isDefault: false,
};

const productForm = (changes: Partial<ProductFormInput> = {}): ProductFormInput => ({
  name: "Yeni ürün",
  slug: "yeni-urun",
  sku: "NEW-1",
  summary: "",
  description: "",
  type: "PHYSICAL",
  status: "ACTIVE",
  categoryId: "",
  price: "1.250,50",
  compareAt: "",
  trackInventory: true,
  loadedStock: 0,
  stock: "5",
  isFeatured: false,
  digitalFileKey: "",
  digitalFileName: "",
  images: [],
  ...changes,
});

describe("authentication", () => {
  it("rejects anonymous callers", async () => {
    await expect(requireUser()).rejects.toThrow("UNAUTHENTICATED");
    const product = await createProduct();
    expect(await addToCartAction({ productId: product.id, quantity: 1 })).toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
    });
  });

  it("creates a customer profile, never an administrator, for a new identity", async () => {
    const user = await resolveUser({
      provider: "SUPABASE",
      authId: crypto.randomUUID(),
      email: "new@example.test",
      name: "New",
    });
    expect(user?.role).toBe("CUSTOMER");
    expect(await getDb().emailMessage.count({ where: { template: "welcome" } })).toBe(1);
  });

  it("keeps mock and real identities apart, even with the same id", async () => {
    const admin = await createUser("ADMIN");
    session.identity = { provider: "SUPABASE", authId: admin.authId, email: admin.email };
    const resolved = await requireUser();
    expect(resolved.id).not.toBe(admin.id);
    await expect(requireAdmin()).rejects.toThrow("FORBIDDEN");
  });

  it("rejects closed accounts", async () => {
    const user = await createUser();
    signInAs(user);
    await deleteAccount(user);
    await expect(requireUser()).rejects.toThrow("UNAUTHENTICATED");
  });

  it("rejects tampered mock sessions", () => {
    const cookie = encodeMockSession("musteri@example.test");
    expect(decodeMockSession(cookie)).toEqual({ email: "musteri@example.test" });
    const [, signature] = cookie.split(".");
    const forged = Buffer.from(JSON.stringify({ email: "yonetici@example.test" })).toString(
      "base64url",
    );
    expect(decodeMockSession(`${forged}.${signature}`)).toBeNull();
    expect(decodeMockSession("garbage")).toBeNull();
  });
});

describe("administrator actions", () => {
  it("refuses customers and anonymous callers on every kind of action", async () => {
    const product = await createProduct();
    const calls = () => [
      saveProductAction(null, productForm()),
      setProductStatusAction(product.id, "ARCHIVED"),
      saveCouponAction(null, { code: "HACK", type: "PERCENTAGE", value: "100" }),
      updateFulfillmentAction({ orderId: product.id, target: "SHIPPED" }),
      refundAction({ paymentId: product.id, amount: "1" }),
    ];
    for (const result of await Promise.all(calls())) {
      expect(result).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    }
    signInAs(await createUser());
    for (const result of await Promise.all(calls())) {
      expect(result).toMatchObject({ ok: false, code: "FORBIDDEN" });
    }
    expect(await getDb().product.count()).toBe(1);
    expect(await getDb().coupon.count()).toBe(0);
  });

  it("saves products for administrators and logs it", async () => {
    signInAs(await createUser("ADMIN"));
    expect(await saveProductAction(null, productForm())).toMatchObject({ ok: true });
    const product = await getDb().product.findFirstOrThrow();
    expect(product).toMatchObject({ priceMinor: 125_050, stock: 5, searchText: "yeni urun new-1" });
    expect(await getDb().auditLog.count({ where: { action: "product.created" } })).toBe(1);
    expect(await saveProductAction(null, productForm())).toMatchObject({ code: "SLUG_TAKEN" });
  });

  it("does not undo sales made while the product form was open", async () => {
    signInAs(await createUser("ADMIN"));
    const product = await createProduct({ stock: 10 });
    await getDb().product.update({ where: { id: product.id }, data: { stock: 7 } }); // 3 sold
    const form = productForm({ loadedStock: 10, stock: "15" }); // admin adds 5
    expect(await saveProductAction(product.id, form)).toMatchObject({ ok: true });
    expect((await getDb().product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(12);
  });

  it("refuses to sell a digital product without a file and unsafe image addresses", async () => {
    signInAs(await createUser("ADMIN"));
    expect(await saveProductAction(null, productForm({ type: "DIGITAL" }))).toMatchObject({
      fieldErrors: { digitalFileKey: "digitalFileRequired" },
    });
    const images = [{ url: "javascript:alert(1)", alt: "" }];
    expect(await saveProductAction(null, productForm({ images }))).toMatchObject({
      code: "INVALID_INPUT",
    });
  });
});

describe("customer data", () => {
  it("shows orders only to their owner", async () => {
    const [owner, other] = [await createUser(), await createUser()];
    const product = await createProduct();
    const { orderId } = await placeOrder(owner, [{ productId: product.id, quantity: 1 }]);
    expect(await getOrderForUser(owner.id, orderId)).not.toBeNull();
    expect(await getOrderForUser(other.id, orderId)).toBeNull();
    expect(await getOrderStatusForUser(other.id, orderId)).toBeNull();
  });

  it("does not let a customer change or delete someone else's address", async () => {
    const [owner, other] = [await createUser(), await createUser()];
    await saveAddress(owner.id, null, address);
    const saved = await getDb().address.findFirstOrThrow();
    expect(saved.isDefault).toBe(true);
    await expect(saveAddress(other.id, saved.id, { ...address, line1: "x" })).rejects.toThrow(
      "NOT_FOUND",
    );
    await expect(deleteAddress(other.id, saved.id)).rejects.toThrow("NOT_FOUND");
    expect((await getDb().address.findFirstOrThrow()).line1).toBe("Kordon 1");
  });

  it("anonymises a closed account but keeps its orders", async () => {
    const user = await createUser();
    const product = await createProduct();
    const { orderId, token, payment } = await placeOrder(user, [
      { productId: product.id, quantity: 1 },
    ]);
    await expect(deleteAccount(user)).rejects.toThrow("OPEN_ORDERS");
    await payOrder(token, "FAILURE");
    await settlePayment(payment.id);
    await saveAddress(user.id, null, address);
    await deleteAccount(user);
    const closed = await getDb().user.findUniqueOrThrow({ where: { id: user.id } });
    expect(closed).toMatchObject({ fullName: "", phone: null });
    expect(closed.email).not.toBe(user.email);
    expect(await getDb().address.count()).toBe(0);
    expect((await getOrder(orderId)).id).toBe(orderId);
    await expect(deleteAccount(await createUser("ADMIN"))).rejects.toThrow("FORBIDDEN");
  });
});

describe("digital downloads", () => {
  const folder = path.join(process.cwd(), ".data", "storage", "private", "test");

  it("opens files only for the buyer, only after payment, and not after a refund", async () => {
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, "guide.txt"), "secret content");
    try {
      const [buyer, other] = [await createUser(), await createUser()];
      const product = await createProduct({
        type: "DIGITAL",
        digitalFileKey: "test/guide.txt",
      });
      const { token, payment } = await placeOrder(buyer, [{ productId: product.id, quantity: 1 }]);
      expect(await getDb().entitlement.count()).toBe(0);
      await payOrder(token);
      await settlePayment(payment.id);
      const entitlement = await getDb().entitlement.findFirstOrThrow();

      const download = await openDownload(buyer.id, entitlement.id);
      expect(download.kind === "file" && Buffer.from(download.bytes).toString()).toBe(
        "secret content",
      );
      await expect(openDownload(other.id, entitlement.id)).rejects.toThrow("NOT_FOUND");
      await getDb().entitlement.update({
        where: { id: entitlement.id },
        data: { status: "REVOKED" },
      });
      await expect(openDownload(buyer.id, entitlement.id)).rejects.toThrow("NOT_FOUND");
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});

describe("rate limiting", () => {
  it("counts atomically across parallel requests", async () => {
    const { limit } = RATE_LIMITS.login;
    const results = await Promise.all(
      Array.from({ length: limit + 5 }, () => consumeRateLimit("login", "ip:1.2.3.4")),
    );
    expect(results.filter(Boolean)).toHaveLength(limit);
    expect(await consumeRateLimit("login", "ip:5.6.7.8")).toBe(true);
    const [bucket] = await getDb().rateLimitBucket.findMany();
    expect(bucket?.key).not.toContain("1.2.3.4");
  });
});
