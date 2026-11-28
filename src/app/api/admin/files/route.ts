import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/lib/auth";
import { getStorage } from "@/lib/storage";

const TYPES: Record<string, string> = { pdf: "application/pdf", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** عرض ملف خاص (رخصة مدرب) للإدارة فقط */
export async function GET(req: Request) {
  try {
    await requireRole("ADMIN");
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
  const key = new URL(req.url).searchParams.get("key") ?? "";
  const storage = getStorage();
  const ext = key.split(".").pop() ?? "";
  if (!key.startsWith("licenses/")) return NextResponse.json({ errors: ["الملف غير موجود"] }, { status: 404 });
  const signed = await storage.downloadUrl(key, TYPES[ext] ?? "application/octet-stream", 300);
  if (signed) return NextResponse.redirect(signed, { headers: { "Cache-Control": "private, no-store" } });
  const bytes = await storage.get(key);
  if (!bytes) return NextResponse.json({ errors: ["الملف غير موجود"] }, { status: 404 });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; plugin-types application/pdf",
    },
  });
}
