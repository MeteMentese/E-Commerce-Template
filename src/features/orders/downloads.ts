import "server-only";
import { commerceConfig } from "@/config/commerce";
import { getDb } from "@/lib/database/client";
import { getStorage, type PrivateDownload } from "@/lib/storage";
import { safeFileName } from "@/lib/storage/validation";
import { AppError } from "@/lib/utils/errors";

/**
 * Opens a purchased file. The entitlement must be active and belong to this
 * user; any other id looks exactly like one that does not exist.
 */
export async function openDownload(
  userId: string,
  entitlementId: string,
): Promise<PrivateDownload & { fileName: string }> {
  const entitlement = await getDb().entitlement.findFirst({
    where: { id: entitlementId, userId, status: "ACTIVE" },
    include: { product: true },
  });
  if (!entitlement?.product.digitalFileKey) throw new AppError("NOT_FOUND");
  const fileName = safeFileName(entitlement.product.digitalFileName ?? entitlement.product.slug);
  const download = await getStorage().openPrivateFile(entitlement.product.digitalFileKey, {
    fileName,
    expiresInSeconds: commerceConfig.downloads.signedUrlSeconds,
  });
  if (!download) throw new AppError("NOT_FOUND");
  await getDb().entitlement.update({
    where: { id: entitlement.id },
    data: { downloadCount: { increment: 1 }, lastDownloadedAt: new Date() },
  });
  return { ...download, fileName };
}
