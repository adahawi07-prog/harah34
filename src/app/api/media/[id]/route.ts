import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { AuthError, getCurrentUser, requireRole } from "@/lib/auth";
import { canViewMedia, relationTo } from "@/lib/player-access";
import { playerContext, viewerFor } from "@/lib/player-service";
import { getStorage, LocalStorage } from "@/lib/storage";
import { deleteMedia } from "@/lib/media-service";

const PRIVATE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

/** عرض صورة أو مقطع: يتحقق من الصلاحية وموافقة النشر في كل طلب */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const media = await db.media.findUnique({ where: { id: (await params).id } });
  const notFound = NextResponse.json({ errors: ["الملف غير موجود"] }, { status: 404, headers: PRIVATE });
  if (!media || media.status !== "READY") return notFound;
  const ctx = await playerContext(media.playerId);
  const viewer = await viewerFor(await getCurrentUser());
  if (!ctx || !canViewMedia(relationTo(viewer, ctx), ctx)) return notFound;

  const storage = getStorage();
  const signed = await storage.downloadUrl(media.url, media.contentType, 300);
  if (signed) return NextResponse.redirect(signed, { headers: PRIVATE });

  // التخزين المحلي: نقدّم الملف بأنفسنا مع دعم Range لتقديم المقطع وترجيعه
  const local = storage as LocalStorage;
  const size = (await local.head(media.url))?.size;
  if (size === undefined) return notFound;
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  const base = { ...PRIVATE, "Content-Type": media.contentType, "Accept-Ranges": "bytes", "Content-Disposition": "inline" };
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const body = Readable.toWeb(local.stream(media.url, { start, end })) as ReadableStream;
    return new NextResponse(body, { status: 206, headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  const body = Readable.toWeb(local.stream(media.url)) as ReadableStream;
  return new NextResponse(body, { headers: { ...base, "Content-Length": String(size) } });
}

/** حذف: الإدارة، أو من رفعه، أو ولي الأمر */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole();
    const r = await deleteMedia(user, (await params).id);
    if (!r.ok) return NextResponse.json({ errors: [r.error] }, { status: r.status });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
}
