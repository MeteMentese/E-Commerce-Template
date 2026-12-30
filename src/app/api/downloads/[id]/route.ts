import { requireUser } from "@/features/auth/session";
import { openDownload } from "@/features/orders/downloads";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { AppError } from "@/lib/utils/errors";
import { errorResponse } from "@/lib/utils/http";
import { uuidSchema } from "@/schemas/common";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await enforceRateLimit("download", user.id);
    const id = uuidSchema.safeParse((await params).id);
    if (!id.success) throw new AppError("NOT_FOUND");
    const download = await openDownload(user.id, id.data);
    if (download.kind === "redirect") {
      return new Response(null, {
        status: 303,
        headers: {
          Location: download.url,
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
    return new Response(Buffer.from(download.bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(download.fileName)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse("download", error);
  }
}
