import type { ApprovalStatus } from "@prisma/client";

export const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  PENDING: "بانتظار المراجعة",
  APPROVED: "معتمد",
  REJECTED: "مرفوض",
};

export const ROLE_LABELS = { ADMIN: "الإدارة", COACH: "مدرب", TEAM_MANAGER: "مسؤول فريق", GUARDIAN: "ولي أمر", SCOUT: "كشّاف" } as const;

export const AUDIT_LABELS: Record<string, string> = {
  "team.status": "حالة فريق",
  "team.consent.resend": "إعادة إرسال روابط الموافقة",
  "user.role": "تغيير دور",
  "coach.review": "مراجعة طلب مدرب",
  "scout.review": "مراجعة طلب كشّاف",
  "season.create": "إنشاء موسم",
  "season.schedule": "توليد قرعة",
  "match.assign": "إسناد مباراة",
  "match.status": "حالة مباراة",
  "match.event.add": "تسجيل حدث",
  "match.event.delete": "حذف حدث",
  "evaluation.save": "حفظ تقييمات",
  "media.upload": "رفع صورة أو مقطع",
  "media.delete": "حذف صورة أو مقطع",
  "consent.grant": "موافقة ولي أمر",
  "consent.revoke": "سحب موافقة ولي أمر",
  "player.id_verify": "توثيق هوية لاعب",
};

export const dateTimeFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
  timeZone: "Asia/Riyadh",
  dateStyle: "medium",
  timeStyle: "short",
});
export const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", dateStyle: "medium" });

export function badge(status: ApprovalStatus) {
  return status === "APPROVED" ? "bg-pitch/15 text-pitch-text" : status === "REJECTED" ? "bg-red-100 text-red-800" : "bg-gold/20 text-ink";
}
