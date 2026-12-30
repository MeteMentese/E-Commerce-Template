import { AppError } from "@/lib/utils/errors";

/** Vercel functions accept request bodies up to 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

type ImageType = { extension: "jpg" | "png" | "webp" | "avif"; contentType: string };

/**
 * Detects the type from the file's own bytes. The name and Content-Type sent by
 * the browser are ignored. SVG is refused because it can contain scripts.
 */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { extension: "jpg", contentType: "image/jpeg" };
  }
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a) {
    return { extension: "png", contentType: "image/png" };
  }
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return { extension: "webp", contentType: "image/webp" };
  }
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) {
    return { extension: "avif", contentType: "image/avif" };
  }
  return null;
}

export async function readUpload(file: unknown): Promise<{ bytes: Uint8Array; name: string }> {
  if (!(file instanceof File) || file.size === 0) throw new AppError("FILE_INVALID");
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError("FILE_TOO_LARGE");
  return { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name };
}

/** A display name safe for a Content-Disposition header. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f"\\/:*?<>|;]/g, "_")
    .trim()
    .slice(0, 120);
  return cleaned.replace(/^\.+/, "") || "dosya";
}

/** Object keys may be typed by an admin, so they are checked strictly. */
export function isSafeObjectKey(key: string): boolean {
  return (
    /^[A-Za-z0-9][A-Za-z0-9._/-]{0,250}$/.test(key) && !key.includes("..") && !key.includes("//")
  );
}
