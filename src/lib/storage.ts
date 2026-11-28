// تخزين الملفات الخاصة (رخص المدربين، صور ومقاطع اللاعبين). لا يوجد أي ملف عام.
// STORAGE_PROVIDER=local (التطوير: مجلد على القرص) | s3 (AWS S3 أو Cloudflare R2 أو Supabase Storage أو MinIO)
import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile, open } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { hmac, randomToken, safeEqualHex } from "./secrets.ts";

export type UploadTarget = { url: string; headers: Record<string, string> };

export interface FileStorage {
  readonly kind: "local" | "s3";
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  head(key: string): Promise<{ size: number } | null>;
  /** أول n بايت من الملف، للتحقق من نوعه الحقيقي */
  readStart(key: string, n: number): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
  /** رابط مؤقت يرفع إليه المتصفح الملف مباشرة (PUT) */
  uploadUrl(key: string, contentType: string, size: number, expiresSec: number): Promise<UploadTarget>;
  /** رابط تنزيل مؤقت، أو null إذا كان التطبيق نفسه يقدّم الملف (التخزين المحلي) */
  downloadUrl(key: string, contentType: string, expiresSec: number): Promise<string | null>;
}

const KEY_RE = /^[a-z-]+\/[A-Za-z0-9_-]{43}\.[a-z0-9]{3,4}$/;

/** مفتاح عشوائي لا يمكن تخمينه ولا يحتوي اسم اللاعب */
export function newKey(prefix: string, ext: string): string {
  return `${prefix}/${randomToken()}.${ext}`;
}

export function isValidKey(key: string): boolean {
  return KEY_RE.test(key);
}

// ——— التخزين المحلي (للتطوير فقط) ———

/** توقيع رابط الرفع المحلي */
export function signLocalUpload(key: string, contentType: string, size: number, exp: number): string {
  return hmac(`upload:${key}:${contentType}:${size}:${exp}`);
}

export function verifyLocalUpload(key: string, contentType: string, size: number, exp: number, sig: string, now = Date.now()): boolean {
  if (!isValidKey(key) || !/^[0-9a-f]{64}$/.test(sig) || exp * 1000 < now) return false;
  return safeEqualHex(signLocalUpload(key, contentType, size, exp), sig);
}

export class LocalStorage implements FileStorage {
  readonly kind = "local" as const;
  constructor(private root: string) {}
  file(key: string): string {
    if (!isValidKey(key)) throw new Error("مفتاح غير صالح");
    return path.join(this.root, key);
  }
  async put(key: string, bytes: Uint8Array) {
    const f = this.file(key);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, bytes);
  }
  async get(key: string) {
    if (!isValidKey(key)) return null;
    return readFile(this.file(key)).catch(() => null);
  }
  async head(key: string) {
    if (!isValidKey(key)) return null;
    const s = await stat(this.file(key)).catch(() => null);
    return s ? { size: s.size } : null;
  }
  async readStart(key: string, n: number) {
    if (!isValidKey(key)) return null;
    const fh = await open(this.file(key), "r").catch(() => null);
    if (!fh) return null;
    try {
      const buf = Buffer.alloc(n);
      const { bytesRead } = await fh.read(buf, 0, n, 0);
      return new Uint8Array(buf.subarray(0, bytesRead));
    } finally {
      await fh.close();
    }
  }
  async delete(key: string) {
    if (isValidKey(key)) await rm(this.file(key), { force: true });
  }
  async uploadUrl(key: string, contentType: string, size: number, expiresSec: number) {
    const exp = Math.floor(Date.now() / 1000) + expiresSec;
    const q = new URLSearchParams({ key, ct: contentType, size: String(size), exp: String(exp), sig: signLocalUpload(key, contentType, size, exp) });
    return { url: `/api/storage/upload?${q}`, headers: { "Content-Type": contentType } };
  }
  async downloadUrl() {
    return null;
  }
  stream(key: string, range?: { start: number; end: number }) {
    return createReadStream(this.file(key), range);
  }
}

// ——— S3 ومتوافقاته ———

export class S3Storage implements FileStorage {
  readonly kind = "s3" as const;
  constructor(private client: S3Client, private bucket: string) {}
  async put(key: string, bytes: Uint8Array, contentType: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: bytes, ContentType: contentType }));
  }
  async get(key: string) {
    if (!isValidKey(key)) return null;
    try {
      const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return r.Body ? await r.Body.transformToByteArray() : null;
    } catch {
      return null;
    }
  }
  async head(key: string) {
    if (!isValidKey(key)) return null;
    try {
      const r = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: r.ContentLength ?? 0 };
    } catch {
      return null;
    }
  }
  async readStart(key: string, n: number) {
    if (!isValidKey(key)) return null;
    try {
      const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${n - 1}` }));
      return r.Body ? await r.Body.transformToByteArray() : null;
    } catch {
      return null;
    }
  }
  async delete(key: string) {
    if (isValidKey(key)) await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  async uploadUrl(key: string, contentType: string, size: number, expiresSec: number) {
    // الحجم ونوع المحتوى جزء من التوقيع، فلا يمكن رفع ملف أكبر أو بنوع آخر بنفس الرابط
    const url = await getSignedUrl(
      this.client,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: size }),
      { expiresIn: expiresSec, signableHeaders: new Set(["content-type", "content-length"]) },
    );
    return { url, headers: { "Content-Type": contentType } };
  }
  async downloadUrl(key: string, contentType: string, expiresSec: number) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key, ResponseContentType: contentType, ResponseContentDisposition: "inline" }),
      { expiresIn: expiresSec },
    );
  }
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`المتغير ${name} مطلوب للتخزين`);
  return v;
}

let cached: FileStorage | null = null;
export function getStorage(): FileStorage {
  if (cached) return cached;
  const kind = process.env.STORAGE_PROVIDER ?? "local";
  if (kind === "local") {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_LOCAL_STORAGE !== "1") {
      throw new Error("STORAGE_PROVIDER=local غير مناسب للإنتاج. استخدم s3، أو اضبط ALLOW_LOCAL_STORAGE=1 لخادم بقرص دائم");
    }
    cached = new LocalStorage(path.resolve(process.env.STORAGE_DIR ?? "storage"));
  } else if (kind === "s3") {
    const client = new S3Client({
      region: process.env.S3_REGION ?? "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "1",
      credentials: { accessKeyId: required("S3_ACCESS_KEY_ID"), secretAccessKey: required("S3_SECRET_ACCESS_KEY") },
    });
    cached = new S3Storage(client, required("S3_BUCKET"));
  } else throw new Error(`مزوّد تخزين غير معروف: ${kind}`);
  return cached;
}

export function setStorage(s: FileStorage | null) {
  cached = s;
}
