// رفع صور ومقاطع اللاعبين: حجز مفتاح ← رفع مباشر من المتصفح ← تحقق ← جاهز
import type { User } from "@prisma/client";
import { db } from "./db.ts";
import { audit } from "./audit.ts";
import { detectFileType, kindFromContentType, MEDIA_UPLOAD } from "./files.ts";
import { canUploadMedia } from "./player-access.ts";
import { playerContext, viewerFor } from "./player-service.ts";
import { getStorage, newKey } from "./storage.ts";

export type Result<T> = ({ ok: true } & T) | { ok: false; status: number; error: string };

const UPLOAD_URL_TTL_SEC = 15 * 60;

export async function requestUpload(
  user: User,
  input: { playerId: string; matchId: string; contentType: string; size: number; caption?: string | null },
): Promise<Result<{ mediaId: string; uploadUrl: string; headers: Record<string, string> }>> {
  await purgeStaleUploads();
  const type = kindFromContentType(input.contentType);
  if (!type) return { ok: false, status: 400, error: "نوع الملف غير مقبول. الصور: JPG أو PNG أو WebP، والمقاطع: MP4 أو MOV أو WebM" };
  const limit = MEDIA_UPLOAD[type.media].maxBytes;
  if (!Number.isInteger(input.size) || input.size <= 0) return { ok: false, status: 400, error: "الملف فارغ" };
  if (input.size > limit) return { ok: false, status: 400, error: `الحد الأقصى ${limit / 1024 / 1024} ميقابايت` };

  const ctx = await playerContext(input.playerId);
  if (!ctx) return { ok: false, status: 404, error: "اللاعب غير موجود" };
  const match = await db.match.findUnique({ where: { id: input.matchId }, select: { coachId: true, homeTeamId: true, awayTeamId: true } });
  const denied = canUploadMedia(await viewerFor(user), ctx, match, ctx.teamId);
  if (denied) return { ok: false, status: 403, error: denied };

  const key = newKey("media", type.kind);
  const media = await db.media.create({
    data: {
      playerId: input.playerId, matchId: input.matchId, url: key, kind: type.media,
      contentType: input.contentType, sizeBytes: input.size, caption: input.caption || null, uploadedById: user.id,
    },
  });
  const target = await getStorage().uploadUrl(key, input.contentType, input.size, UPLOAD_URL_TTL_SEC);
  return { ok: true, mediaId: media.id, uploadUrl: target.url, headers: target.headers };
}

/** بعد الرفع: نتأكد أن الملف موجود وحجمه كما أُعلن ونوعه الحقيقي مطابق، وإلا يُحذف */
export async function completeUpload(user: User, mediaId: string): Promise<Result<object>> {
  const media = await db.media.findUnique({ where: { id: mediaId } });
  if (!media || media.uploadedById !== user.id) return { ok: false, status: 404, error: "الملف غير موجود" };
  if (media.status === "READY") return { ok: true };

  const storage = getStorage();
  const fail = async (error: string) => {
    await storage.delete(media.url).catch(() => {});
    await db.media.delete({ where: { id: mediaId } });
    return { ok: false as const, status: 400, error };
  };
  const head = await storage.head(media.url);
  if (!head) return fail("لم يكتمل رفع الملف، حاول مرة ثانية");
  if (head.size !== media.sizeBytes) return fail("حجم الملف لا يطابق ما أُرسل");
  const start = await storage.readStart(media.url, 16);
  const actual = start ? detectFileType(start) : null;
  if (!actual || kindFromContentType(media.contentType)?.kind !== actual) return fail("محتوى الملف لا يطابق نوعه");

  // قد يسحب ولي الأمر موافقته أثناء الرفع
  const ctx = await playerContext(media.playerId);
  if (!ctx?.scopes.includes("MEDIA")) return fail("سُحبت موافقة النشر");

  await db.$transaction([
    db.media.update({ where: { id: mediaId }, data: { status: "READY" } }),
    audit(db, user.id, "media.upload", "Player", media.playerId, { mediaId, kind: media.kind, sizeBytes: media.sizeBytes, matchId: media.matchId }),
  ]);
  return { ok: true };
}

export async function deleteMedia(user: User, mediaId: string): Promise<Result<object>> {
  const media = await db.media.findUnique({ where: { id: mediaId } });
  if (!media) return { ok: false, status: 404, error: "الملف غير موجود" };
  const ctx = await playerContext(media.playerId);
  const isGuardian = ctx?.guardianPhone === user.phone;
  if (user.role !== "ADMIN" && media.uploadedById !== user.id && !isGuardian) {
    return { ok: false, status: 403, error: "ليس لديك صلاحية لحذف هذا الملف" };
  }
  await getStorage().delete(media.url);
  await db.$transaction([
    db.media.delete({ where: { id: mediaId } }),
    audit(db, user.id, "media.delete", "Player", media.playerId, { mediaId, kind: media.kind }),
  ]);
  return { ok: true };
}

/** يحذف الحجوزات التي لم يكتمل رفعها خلال ساعة (تُستدعى من لوحة الإدارة أو مهمة دورية) */
export async function purgeStaleUploads(now = new Date()) {
  const stale = await db.media.findMany({ where: { status: "PENDING_UPLOAD", createdAt: { lt: new Date(now.getTime() - 3_600_000) } } });
  const storage = getStorage();
  for (const m of stale) {
    await storage.delete(m.url).catch(() => {});
    await db.media.delete({ where: { id: m.id } });
  }
  return stale.length;
}
