// تخزين الملفات الخاصة (رخص المدربين). محلي على القرص في التطوير.
// المرحلة 3: إضافة مزوّد S3 أو Supabase Storage لنفس الواجهة.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "./secrets.ts";

export interface FileStorage {
  put(prefix: string, ext: string, bytes: Uint8Array): Promise<string>;
  get(key: string): Promise<Uint8Array | null>;
}

const KEY_RE = /^[a-z-]+\/[A-Za-z0-9_-]{43}\.[a-z]{3,4}$/;

export class LocalStorage implements FileStorage {
  constructor(private root: string) {}
  async put(prefix: string, ext: string, bytes: Uint8Array) {
    const key = `${prefix}/${randomToken()}.${ext}`;
    const file = path.join(this.root, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
    return key;
  }
  async get(key: string) {
    if (!KEY_RE.test(key)) return null; // يمنع الخروج من المجلد (../)
    return readFile(path.join(this.root, key)).catch(() => null);
  }
}

let cached: FileStorage | null = null;
export function getStorage(): FileStorage {
  if (cached) return cached;
  const kind = process.env.STORAGE_PROVIDER ?? "local";
  if (kind !== "local") throw new Error(`مزوّد تخزين غير مدعوم بعد: ${kind}`);
  cached = new LocalStorage(path.resolve(process.env.STORAGE_DIR ?? "storage"));
  return cached;
}

export function setStorage(s: FileStorage | null) {
  cached = s;
}
