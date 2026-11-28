// التحقق من الملفات المرفوعة من محتواها الفعلي، لا من اسمها أو نوعها المعلن

export type FileKind = "pdf" | "jpeg" | "png" | "webp" | "mp4" | "mov" | "webm";

export const LICENSE_UPLOAD = {
  maxBytes: 4 * 1024 * 1024, // أقل من حد Vercel لحجم الطلب (4.5 ميقابايت)
  kinds: ["pdf", "jpeg", "png", "webp"] as FileKind[],
};

export const CONTENT_TYPES: Record<FileKind, string> = {
  pdf: "application/pdf",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

/** صور ومقاطع اللاعبين */
export const MEDIA_UPLOAD = {
  image: { kinds: ["jpeg", "png", "webp"] as FileKind[], maxBytes: 10 * 1024 * 1024 },
  video: { kinds: ["mp4", "mov", "webm"] as FileKind[], maxBytes: 150 * 1024 * 1024 },
};

/** نوع الملف من Content-Type الذي يعلنه المتصفح (يُتحقق منه لاحقًا من المحتوى) */
export function kindFromContentType(ct: string): { kind: FileKind; media: "image" | "video" } | null {
  const entry = (Object.entries(CONTENT_TYPES) as [FileKind, string][]).find(([, v]) => v === ct);
  if (!entry) return null;
  const kind = entry[0];
  if (MEDIA_UPLOAD.image.kinds.includes(kind)) return { kind, media: "image" };
  if (MEDIA_UPLOAD.video.kinds.includes(kind)) return { kind, media: "video" };
  return null;
}

export function detectFileType(bytes: Uint8Array): FileKind | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf"; // %PDF-
  if (starts(0xff, 0xd8, 0xff)) return "jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "webp";
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return "webm";
  // MP4/MOV: الصندوق الأول "ftyp" يبدأ عند البايت 4، ونوعه عند البايت 8
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    return brand === "qt  " ? "mov" : "mp4";
  }
  return null;
}

export function validateUpload(bytes: Uint8Array, allowed: FileKind[], maxBytes: number): { kind: FileKind } | { error: string } {
  if (bytes.length === 0) return { error: "الملف فارغ" };
  if (bytes.length > maxBytes) return { error: `حجم الملف أكبر من ${Math.round(maxBytes / 1024 / 1024)} ميقابايت` };
  const kind = detectFileType(bytes);
  if (!kind || !allowed.includes(kind)) return { error: "نوع الملف غير مقبول. ارفع PDF أو صورة" };
  return { kind };
}
