"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { isFeatureEnabled } from "@/config/site";
import { requireAdmin } from "@/features/auth/session";
import { updateFulfillment } from "@/features/orders/fulfillment";
import { refundPayment, resolveUncertainRefund } from "@/features/payments/refunds";
import { settlePayment } from "@/features/payments/settlement";
import { flushEmailsSafely } from "@/lib/email/send";
import { PaymentProviderError } from "@/lib/payments/types";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/request";
import { getStorage } from "@/lib/storage";
import { detectImageType, readUpload, safeFileName } from "@/lib/storage/validation";
import { parseInput, runAction } from "@/lib/utils/action";
import { AppError } from "@/lib/utils/errors";
import { slugify } from "@/lib/utils/text";
import {
  categoryFormSchema,
  couponFormSchema,
  fulfillmentFormSchema,
  productFormSchema,
  refundFormSchema,
} from "@/schemas/admin";
import { uuidSchema } from "@/schemas/common";
import { recordAudit } from "./audit";
import {
  deleteCategory,
  resolveOrderReview,
  saveCategory,
  saveCoupon,
  saveProduct,
  setCouponActive,
  setProductStatus,
} from "./catalog";

// Every action below starts with requireAdmin(). Server Actions are public HTTP
// endpoints, so the check in the admin layout does not protect them.

const parseId = (id: string | null) => (id === null ? null : parseInput(uuidSchema, id));

function refreshCatalog() {
  revalidatePath("/", "layout");
}

export async function saveProductAction(id: string | null, input: unknown) {
  return runAction("admin.saveProduct", async () => {
    const admin = await requireAdmin();
    const savedId = await saveProduct(admin, parseId(id), parseInput(productFormSchema, input));
    refreshCatalog();
    return { id: savedId };
  });
}

export async function setProductStatusAction(id: string, status: unknown) {
  return runAction("admin.setProductStatus", async () => {
    const admin = await requireAdmin();
    const next = parseInput(z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]), status);
    await setProductStatus(admin, parseInput(uuidSchema, id), next);
    refreshCatalog();
  });
}

export async function uploadProductImageAction(form: FormData) {
  return runAction("admin.uploadImage", async () => {
    const admin = await requireAdmin();
    await enforceRateLimit("upload", admin.id);
    const { bytes } = await readUpload(form.get("file"));
    const type = detectImageType(bytes);
    if (!type) throw new AppError("FILE_INVALID");
    const url = await getStorage().savePublicImage(
      `${randomUUID()}.${type.extension}`,
      bytes,
      type.contentType,
    );
    await recordAudit({ actorId: admin.id, action: "product.image_uploaded", entityType: "file" });
    return { url };
  });
}

/** Files above 4 MB are uploaded in the Supabase dashboard; see docs/supabase-setup.md. */
export async function uploadDigitalFileAction(form: FormData) {
  return runAction("admin.uploadDigitalFile", async () => {
    const admin = await requireAdmin();
    await enforceRateLimit("upload", admin.id);
    const { bytes, name } = await readUpload(form.get("file"));
    const extension = /\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1]?.toLowerCase();
    const base = slugify(name.replace(/\.[^.]*$/, "")) || "file";
    const key = `${randomUUID()}/${base}${extension ? `.${extension}` : ""}`;
    await getStorage().savePrivateFile(key, bytes);
    await recordAudit({ actorId: admin.id, action: "product.file_uploaded", entityType: "file" });
    return { key, fileName: safeFileName(name) };
  });
}

export async function saveCategoryAction(id: string | null, input: unknown) {
  return runAction("admin.saveCategory", async () => {
    const admin = await requireAdmin();
    await saveCategory(admin, parseId(id), parseInput(categoryFormSchema, input));
    refreshCatalog();
  });
}

export async function deleteCategoryAction(id: string) {
  return runAction("admin.deleteCategory", async () => {
    const admin = await requireAdmin();
    await deleteCategory(admin, parseInput(uuidSchema, id));
    refreshCatalog();
  });
}

export async function saveCouponAction(id: string | null, input: unknown) {
  return runAction("admin.saveCoupon", async () => {
    const admin = await requireAdmin();
    if (!isFeatureEnabled("coupons")) throw new AppError("FEATURE_DISABLED");
    await saveCoupon(admin, parseId(id), parseInput(couponFormSchema, input));
    revalidatePath("/admin/coupons");
  });
}

export async function setCouponActiveAction(id: string, isActive: boolean) {
  return runAction("admin.setCouponActive", async () => {
    const admin = await requireAdmin();
    await setCouponActive(admin, parseInput(uuidSchema, id), parseInput(z.boolean(), isActive));
    revalidatePath("/admin/coupons");
  });
}

export async function updateFulfillmentAction(input: unknown) {
  return runAction("admin.updateFulfillment", async () => {
    const admin = await requireAdmin();
    const { orderId, target, ...shipment } = parseInput(fulfillmentFormSchema, input);
    await updateFulfillment(admin, orderId, target, shipment);
    after(flushEmailsSafely);
    revalidatePath(`/admin/orders/${orderId}`);
  });
}

export async function refundAction(input: unknown) {
  return runAction("admin.refund", async () => {
    const admin = await requireAdmin();
    await enforceRateLimit("refund", admin.id);
    const { amount, ...form } = parseInput(refundFormSchema, input);
    try {
      await refundPayment(admin, { ...form, amountMinor: amount }, await getClientIp());
    } finally {
      revalidatePath("/admin", "layout");
    }
    after(flushEmailsSafely);
  });
}

export async function resolveRefundAction(refundId: string, outcome: unknown) {
  return runAction("admin.resolveRefund", async () => {
    const admin = await requireAdmin();
    await resolveUncertainRefund(
      admin,
      parseInput(uuidSchema, refundId),
      parseInput(z.enum(["SUCCEEDED", "FAILED"]), outcome),
    );
    after(flushEmailsSafely);
    revalidatePath("/admin", "layout");
  });
}

export async function resolveReviewAction(orderId: string) {
  return runAction("admin.resolveReview", async () => {
    const admin = await requireAdmin();
    await resolveOrderReview(admin, parseInput(uuidSchema, orderId));
    revalidatePath("/admin", "layout");
  });
}

/** Reads the payment from the provider again. It cannot mark anything as paid by itself. */
export async function recheckPaymentAction(paymentId: string) {
  return runAction("admin.recheckPayment", async () => {
    const admin = await requireAdmin();
    const id = parseInput(uuidSchema, paymentId);
    await recordAudit({
      actorId: admin.id,
      action: "payment.rechecked",
      entityType: "payment",
      entityId: id,
    });
    try {
      const state = await settlePayment(id);
      after(flushEmailsSafely);
      revalidatePath("/admin", "layout");
      return { state };
    } catch (error) {
      if (error instanceof PaymentProviderError) throw new AppError("PAYMENT_INIT_FAILED");
      throw error;
    }
  });
}
