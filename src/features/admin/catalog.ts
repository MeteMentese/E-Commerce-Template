import "server-only";
import { isFeatureEnabled, siteConfig } from "@/config/site";
import type { UserModel } from "@/generated/prisma/models";
import { getDb, inTransaction, isUniqueViolation } from "@/lib/database/client";
import { zonedDay } from "@/lib/utils/dates";
import { AppError, type ErrorCode } from "@/lib/utils/errors";
import { buildSearchText } from "@/lib/utils/text";
import type { categoryFormSchema, CouponFormData, ProductFormData } from "@/schemas/admin";
import type { z } from "zod";
import { recordAudit } from "./audit";

async function translateUnique<T>(work: Promise<T>, code: ErrorCode): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError(code);
    throw error;
  }
}

export async function saveProduct(admin: UserModel, id: string | null, form: ProductFormData) {
  if (!isFeatureEnabled(form.type === "PHYSICAL" ? "physicalProducts" : "digitalProducts")) {
    throw new AppError("FEATURE_DISABLED");
  }
  const data = {
    name: form.name,
    slug: form.slug,
    sku: form.sku,
    summary: form.summary,
    description: form.description,
    searchText: buildSearchText(form),
    type: form.type,
    status: form.status,
    categoryId: form.categoryId,
    priceMinor: form.price,
    compareAtMinor: form.compareAt,
    currency: siteConfig.currency,
    trackInventory: form.trackInventory,
    isFeatured: form.isFeatured,
    digitalFileKey: form.type === "DIGITAL" ? form.digitalFileKey || null : null,
    digitalFileName: form.type === "DIGITAL" ? form.digitalFileName || null : null,
  };
  const images = form.images.map((image, position) => ({ ...image, position }));

  return translateUnique(
    inTransaction(async (tx) => {
      if (id === null) {
        const product = await tx.product.create({
          data: { ...data, stock: form.stock, images: { create: images } },
        });
        await recordAudit(
          {
            actorId: admin.id,
            action: "product.created",
            entityType: "product",
            entityId: product.id,
          },
          tx,
        );
        return product.id;
      }
      await tx.$queryRaw`SELECT 1 FROM "products" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const before = await tx.product.findUnique({ where: { id } });
      if (!before) throw new AppError("NOT_FOUND");
      // Apply the admin's change as a difference: units sold or released since
      // the form was opened are kept.
      const stock = Math.max(0, before.stock + form.stock - form.loadedStock);
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.product.update({
        where: { id },
        data: { ...data, stock, images: { create: images } },
      });
      await recordAudit(
        {
          actorId: admin.id,
          action: "product.updated",
          entityType: "product",
          entityId: id,
          metadata: {
            ...(before.priceMinor !== form.price
              ? { priceFrom: before.priceMinor, priceTo: form.price }
              : {}),
            ...(before.stock !== stock ? { stockFrom: before.stock, stockTo: stock } : {}),
            ...(before.status !== form.status
              ? { statusFrom: before.status, statusTo: form.status }
              : {}),
          },
        },
        tx,
      );
      return id;
    }),
    "SLUG_TAKEN",
  );
}

export async function setProductStatus(
  admin: UserModel,
  id: string,
  status: "ACTIVE" | "DRAFT" | "ARCHIVED",
) {
  await inTransaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id } });
    if (!product) throw new AppError("NOT_FOUND");
    if (status === "ACTIVE" && product.type === "DIGITAL" && !product.digitalFileKey) {
      throw new AppError("FILE_INVALID");
    }
    await tx.product.update({ where: { id }, data: { status } });
    await recordAudit(
      {
        actorId: admin.id,
        action: "product.status_changed",
        entityType: "product",
        entityId: id,
        metadata: { from: product.status, to: status },
      },
      tx,
    );
  });
}

export async function saveCategory(
  admin: UserModel,
  id: string | null,
  form: z.output<typeof categoryFormSchema>,
) {
  await translateUnique(
    inTransaction(async (tx) => {
      const category = id
        ? await tx.category.update({ where: { id }, data: form })
        : await tx.category.create({ data: form });
      await recordAudit(
        {
          actorId: admin.id,
          action: id ? "category.updated" : "category.created",
          entityType: "category",
          entityId: category.id,
        },
        tx,
      );
    }),
    "SLUG_TAKEN",
  );
}

export async function deleteCategory(admin: UserModel, id: string) {
  await inTransaction(async (tx) => {
    // Products keep existing without a category (ON DELETE SET NULL).
    const deleted = await tx.category.deleteMany({ where: { id } });
    if (deleted.count === 0) throw new AppError("NOT_FOUND");
    await recordAudit(
      { actorId: admin.id, action: "category.deleted", entityType: "category", entityId: id },
      tx,
    );
  });
}

export async function saveCoupon(admin: UserModel, id: string | null, form: CouponFormData) {
  const data = {
    code: form.code,
    type: form.type,
    value: form.value,
    minOrderMinor: form.minOrder ?? 0,
    usageLimit: form.usageLimit === 0 ? null : form.usageLimit,
    perUserLimit: form.perUserLimit === 0 ? null : form.perUserLimit,
    startsAt: form.startsAt ? zonedDay(form.startsAt, "start") : null,
    expiresAt: form.expiresAt ? zonedDay(form.expiresAt, "end") : null,
    isActive: form.isActive,
  };
  await translateUnique(
    inTransaction(async (tx) => {
      if (id) {
        await tx.$queryRaw`SELECT 1 FROM "coupons" WHERE "id" = ${id}::uuid FOR UPDATE`;
        const current = await tx.coupon.findUnique({ where: { id } });
        if (!current) throw new AppError("NOT_FOUND");
        if (data.usageLimit !== null && data.usageLimit < current.usedCount) {
          throw new AppError("COUPON_LIMIT_REACHED");
        }
      }
      const coupon = id
        ? await tx.coupon.update({ where: { id }, data })
        : await tx.coupon.create({ data });
      await recordAudit(
        {
          actorId: admin.id,
          action: id ? "coupon.updated" : "coupon.created",
          entityType: "coupon",
          entityId: coupon.id,
          metadata: { code: coupon.code, isActive: coupon.isActive },
        },
        tx,
      );
    }),
    "CODE_TAKEN",
  );
}

export async function setCouponActive(admin: UserModel, id: string, isActive: boolean) {
  await inTransaction(async (tx) => {
    const changed = await tx.coupon.updateMany({ where: { id }, data: { isActive } });
    if (changed.count === 0) throw new AppError("NOT_FOUND");
    await recordAudit(
      {
        actorId: admin.id,
        action: isActive ? "coupon.activated" : "coupon.deactivated",
        entityType: "coupon",
        entityId: id,
      },
      tx,
    );
  });
}

/** Clears a review flag after an administrator has dealt with the order. */
export async function resolveOrderReview(admin: UserModel, orderId: string) {
  const changed = await getDb().order.updateMany({
    where: { id: orderId, needsReview: true },
    data: { needsReview: false },
  });
  if (changed.count === 0) throw new AppError("NOT_FOUND");
  await recordAudit({
    actorId: admin.id,
    action: "order.review_resolved",
    entityType: "order",
    entityId: orderId,
  });
}
