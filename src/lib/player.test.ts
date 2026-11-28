import { describe, it, expect } from "vitest";
import { canUploadMedia, canViewMedia, relationTo, type PlayerContext, type Viewer } from "./player-access.ts";
import { ratingTrend, trendDelta } from "./rating.ts";
import { detectFileType, kindFromContentType } from "./files.ts";
import { signLocalUpload, verifyLocalUpload, isValidKey, newKey } from "./storage.ts";

const ctx: PlayerContext = {
  guardianPhone: "+966511111111",
  teamManagerId: "mgr",
  teamApproved: true,
  coachIds: ["coach1"],
  scopes: ["PARTICIPATION", "SCOUT_VISIBLE"],
};
const v = (o: Partial<Viewer>): Viewer => ({ id: "u", role: "TEAM_MANAGER", phone: "+966599999999", coachVerified: false, scoutVerified: false, scoutActive: true, ...o });

describe("من يرى ملف اللاعب", () => {
  it("العلاقات المسموحة", () => {
    expect(relationTo(null, ctx)).toBeNull();
    expect(relationTo(v({ role: "ADMIN" }), ctx)).toBe("admin");
    expect(relationTo(v({ phone: "+966511111111" }), ctx)).toBe("guardian");
    expect(relationTo(v({ id: "mgr" }), ctx)).toBe("manager");
    expect(relationTo(v({ id: "coach1", role: "COACH", coachVerified: true }), ctx)).toBe("coach");
    expect(relationTo(v({ role: "SCOUT", scoutVerified: true }), ctx)).toBe("scout");
  });

  it("يرفض الغرباء والمدرب غير المسند وغير المعتمد والكشّاف بلا موافقة", () => {
    expect(relationTo(v({}), ctx)).toBeNull();
    expect(relationTo(v({ id: "coach2", role: "COACH", coachVerified: true }), ctx)).toBeNull();
    expect(relationTo(v({ id: "coach1", role: "COACH", coachVerified: false }), ctx)).toBeNull();
    expect(relationTo(v({ role: "SCOUT", scoutVerified: false }), ctx)).toBeNull();
    expect(relationTo(v({ role: "SCOUT", scoutVerified: true, scoutActive: false }), ctx)).toBeNull();
    expect(relationTo(v({ role: "SCOUT", scoutVerified: true }), { ...ctx, scopes: ["PARTICIPATION"] })).toBeNull();
    expect(relationTo(v({ role: "SCOUT", scoutVerified: true }), { ...ctx, teamApproved: false })).toBeNull();
  });

  it("المقاطع تحتاج موافقة النشر إلا لولي الأمر والإدارة", () => {
    expect(canViewMedia("scout", ctx)).toBe(false);
    expect(canViewMedia("scout", { ...ctx, scopes: [...ctx.scopes, "MEDIA"] })).toBe(true);
    expect(canViewMedia("guardian", ctx)).toBe(true);
    expect(canViewMedia("admin", ctx)).toBe(true);
    expect(canViewMedia(null, { ...ctx, scopes: ["MEDIA"] })).toBe(false);
  });

  it("الرفع لمدرب المباراة فقط وبموافقة النشر", () => {
    const withMedia = { ...ctx, scopes: [...ctx.scopes, "MEDIA" as const] };
    const match = { coachId: "coach1", homeTeamId: "t1", awayTeamId: "t2" };
    const coach = v({ id: "coach1", role: "COACH", coachVerified: true });
    expect(canUploadMedia(coach, withMedia, match, "t1")).toBeNull();
    expect(canUploadMedia(coach, ctx, match, "t1")).toMatch("لم يوافق");
    expect(canUploadMedia(coach, withMedia, match, "t9")).toMatch("ليس في هذه المباراة");
    expect(canUploadMedia(v({ id: "coach2", role: "COACH", coachVerified: true }), withMedia, match, "t1")).toMatch("المسندة");
    expect(canUploadMedia(v({ role: "ADMIN" }), withMedia, match, "t2")).toBeNull();
    expect(canUploadMedia(v({ id: "mgr" }), withMedia, match, "t1")).toMatch("المسندة");
  });
});

describe("تطور التقييم", () => {
  const e = (matchId: string, day: number, s: number, round = day) => ({
    matchId, matchDate: new Date(`2027-01-${String(day).padStart(2, "0")}`), round, opponent: "x",
    technical: s, physical: s, tactical: s, discipline: s,
  });
  it("نقطة لكل مباراة بمتوسط المدربين ومرتبة زمنيًا", () => {
    const t = ratingTrend([e("m2", 10, 8), e("m1", 3, 5), e("m2", 10, 6)]);
    expect(t.map((p) => p.matchId)).toEqual(["m1", "m2"]);
    expect(t[1]).toMatchObject({ average: 7, evaluations: 2 });
  });
  it("الفرق بين البداية والنهاية", () => {
    expect(trendDelta(ratingTrend([e("a", 1, 5), e("b", 2, 6)]))).toBeNull();
    expect(trendDelta(ratingTrend([e("a", 1, 5), e("b", 2, 5), e("c", 3, 7), e("d", 4, 7)]))).toBe(2);
  });
});

describe("المقاطع والرفع المحلي", () => {
  it("يتعرف على MP4 و MOV و WebM", () => {
    const ftyp = (brand: string) => new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, ...[...brand].map((c) => c.charCodeAt(0))]);
    expect(detectFileType(ftyp("isom"))).toBe("mp4");
    expect(detectFileType(ftyp("qt  "))).toBe("mov");
    expect(detectFileType(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe("webm");
    expect(kindFromContentType("video/quicktime")).toEqual({ kind: "mov", media: "video" });
    expect(kindFromContentType("image/png")).toEqual({ kind: "png", media: "image" });
    expect(kindFromContentType("application/pdf")).toBeNull();
    expect(kindFromContentType("text/html")).toBeNull();
  });

  it("رابط الرفع المحلي موقّع ولا يُعاد استخدامه لملف آخر", () => {
    const key = newKey("media", "mp4");
    expect(isValidKey(key)).toBe(true);
    const exp = Math.floor(Date.now() / 1000) + 60;
    const sig = signLocalUpload(key, "video/mp4", 1000, exp);
    expect(verifyLocalUpload(key, "video/mp4", 1000, exp, sig)).toBe(true);
    expect(verifyLocalUpload(key, "video/mp4", 99999, exp, sig)).toBe(false);
    expect(verifyLocalUpload(key, "text/html", 1000, exp, sig)).toBe(false);
    expect(verifyLocalUpload(newKey("media", "mp4"), "video/mp4", 1000, exp, sig)).toBe(false);
    expect(verifyLocalUpload(key, "video/mp4", 1000, exp - 120, signLocalUpload(key, "video/mp4", 1000, exp - 120))).toBe(false);
    expect(verifyLocalUpload("../../etc/passwd", "video/mp4", 1000, exp, sig)).toBe(false);
  });
});
