// اختبار تكامل مع خادم S3 حقيقي أو محلي (MinIO أو moto). يعمل فقط إذا ضُبط S3_TEST_ENDPOINT.
import { describe, it, expect, beforeAll } from "vitest";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { S3Storage, newKey } from "./storage.ts";

const endpoint = process.env.S3_TEST_ENDPOINT;

describe.skipIf(!endpoint)("التخزين S3", () => {
  const client = new S3Client({
    region: "us-east-1", endpoint, forcePathStyle: true,
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });
  const s = new S3Storage(client, "harah34-test");
  beforeAll(async () => {
    await client.send(new CreateBucketCommand({ Bucket: "harah34-test" })).catch(() => {});
  });

  it("رفع مباشر برابط موقّع، ثم قراءة وحذف", async () => {
    const key = newKey("media", "mp4");
    const body = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 1, 2, 3, 4]);
    const target = await s.uploadUrl(key, "video/mp4", body.length, 60);
    const put = await fetch(target.url, { method: "PUT", headers: target.headers, body });
    expect(put.status).toBe(200);
    expect(await s.head(key)).toEqual({ size: 16 });
    expect(Array.from((await s.readStart(key, 8))!)).toEqual([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]);
    const url = await s.downloadUrl(key, "video/mp4", 60);
    const got = await fetch(url!);
    expect(got.status).toBe(200);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(body);
    await s.delete(key);
    expect(await s.head(key)).toBeNull();
  });

  it("put/get للملفات الصغيرة", async () => {
    const key = newKey("licenses", "pdf");
    await s.put(key, new TextEncoder().encode("%PDF-1.4"), "application/pdf");
    expect(new TextDecoder().decode((await s.get(key))!)).toBe("%PDF-1.4");
    expect(await s.get("../x")).toBeNull();
  });
});
