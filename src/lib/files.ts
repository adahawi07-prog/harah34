// التحقق من الملفات المرفوعة من محتواها الفعلي، لا من اسمها أو نوعها المعلن

export type FileKind = "pdf" | "jpeg" | "png" | "webp";

export const LICENSE_UPLOAD = {
  maxBytes: 5 * 1024 * 1024,
  kinds: ["pdf", "jpeg", "png", "webp"] as FileKind[],
};

export const CONTENT_TYPES: Record<FileKind, string> = {
  pdf: "application/pdf",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function detectFileType(bytes: Uint8Array): FileKind | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf"; // %PDF-
  if (starts(0xff, 0xd8, 0xff)) return "jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "webp";
  return null;
}

export function validateUpload(bytes: Uint8Array, allowed: FileKind[], maxBytes: number): { kind: FileKind } | { error: string } {
  if (bytes.length === 0) return { error: "الملف فارغ" };
  if (bytes.length > maxBytes) return { error: `حجم الملف أكبر من ${Math.round(maxBytes / 1024 / 1024)} ميقابايت` };
  const kind = detectFileType(bytes);
  if (!kind || !allowed.includes(kind)) return { error: "نوع الملف غير مقبول. ارفع PDF أو صورة" };
  return { kind };
}
