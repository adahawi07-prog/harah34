// من يرى ملف اللاعب ومقاطعه، ومن يرفع له (منطق خالص)
import type { ConsentScope, Role } from "@prisma/client";

export type Viewer = {
  id: string;
  role: Role;
  phone: string;
  coachVerified: boolean;
  scoutVerified: boolean;
  /** اشتراك الكشّاف ساري (أو الاشتراكات معطّلة) */
  scoutActive: boolean;
};

export type PlayerContext = {
  guardianPhone: string;
  teamManagerId: string;
  teamApproved: boolean;
  /** مدربو مباريات فريق اللاعب */
  coachIds: string[];
  /** الموافقات السارية */
  scopes: ConsentScope[];
};

export type ViewerRelation = "admin" | "guardian" | "manager" | "coach" | "scout" | null;

/**
 * علاقة المشاهد باللاعب. الملف ليس عامًا لأن أغلب اللاعبين قاصرون:
 * الإدارة، ولي الأمر، مسؤول الفريق، مدرب مباريات الفريق المعتمد،
 * والكشّاف المعتمد ذو الاشتراك الساري إذا وافق ولي الأمر على الظهور للكشّافين.
 */
export function relationTo(v: Viewer | null, p: PlayerContext): ViewerRelation {
  if (!v) return null;
  if (v.role === "ADMIN") return "admin";
  if (v.phone === p.guardianPhone) return "guardian";
  if (v.id === p.teamManagerId) return "manager";
  if (v.role === "COACH" && v.coachVerified && p.coachIds.includes(v.id)) return "coach";
  if (
    v.role === "SCOUT" && v.scoutVerified && v.scoutActive && p.teamApproved &&
    p.scopes.includes("SCOUT_VISIBLE") && p.scopes.includes("PARTICIPATION")
  ) return "scout";
  return null;
}

/** الصور والمقاطع تحتاج موافقة النشر، ما عدا ولي الأمر والإدارة (للمراجعة) */
export function canViewMedia(rel: ViewerRelation, p: PlayerContext): boolean {
  if (!rel) return false;
  if (rel === "admin" || rel === "guardian") return true;
  return p.scopes.includes("MEDIA");
}

/** الرفع: الإدارة، أو مدرب المباراة المسندة إليه، وبموافقة نشر سارية دائمًا */
export function canUploadMedia(
  v: Viewer | null,
  p: PlayerContext,
  match: { coachId: string | null; homeTeamId: string; awayTeamId: string } | null,
  playerTeamId: string,
): string | null {
  if (!v) return "سجّل الدخول أولًا";
  if (!p.scopes.includes("MEDIA")) return "ولي الأمر لم يوافق على نشر الصور والمقاطع";
  if (!match) return "اختر المباراة";
  if (match.homeTeamId !== playerTeamId && match.awayTeamId !== playerTeamId) return "اللاعب ليس في هذه المباراة";
  if (v.role === "ADMIN") return null;
  if (v.role === "COACH" && v.coachVerified && match.coachId === v.id) return null;
  return "الرفع لمدرب المباراة المسندة إليه فقط";
}
