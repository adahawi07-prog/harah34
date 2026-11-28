import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const DEV_SECRET = "dev-only-secret-change-me-0123456789abcdef";

/** سرّ التطبيق لبصمات الرموز. إجباري في الإنتاج وطوله 32 حرفًا على الأقل. */
export function appSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET غير مضبوط أو أقصر من 32 حرفًا");
  }
  return DEV_SECRET;
}

/** بصمة HMAC-SHA256 لقيمة سرية قصيرة (رمز تحقق، عنوان IP) */
export function hmac(value: string, secret = appSecret()): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

/** بصمة SHA-256 لرمز عشوائي طويل (جلسة، رابط موافقة) */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** مقارنة بصمتين بزمن ثابت */
export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** رمز عشوائي آمن للروابط والجلسات (256 بت) */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** رمز تحقق رقمي من 6 خانات */
export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}
