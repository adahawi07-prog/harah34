// منطق موافقة ولي الأمر (خالص)
import type { ConsentScope } from "@prisma/client";

export const CONSENT_LINK_TTL_MS = 14 * 24 * 3_600_000; // أسبوعان

export const CONSENT_SCOPES: Record<ConsentScope, { label: string; description: string; required: boolean }> = {
  PARTICIPATION: {
    label: "المشاركة في الدوري",
    description: "يلعب مع فريقه في مباريات دوري الحارة، ويقيّمه المدربون المعتمدون.",
    required: true,
  },
  MEDIA: {
    label: "نشر الصور والمقاطع",
    description: "تُنشر صوره ومقاطعه من المباريات على المنصة.",
    required: false,
  },
  SCOUT_VISIBLE: {
    label: "الظهور للكشّافين",
    description: "يظهر ملفه وتقييماته للكشّافين المعتمدين، بدون أي رقم تواصل. أي طلب تواصل يصلك أنت أولًا.",
    required: false,
  },
};

export type ConsentAnswer = { decision: "accept" | "decline"; media: boolean; scoutVisible: boolean };

/** يحوّل رد ولي الأمر إلى نطاقات تُمنح ونطاقات تُلغى */
export function consentChanges(a: ConsentAnswer): { grant: ConsentScope[]; revoke: ConsentScope[] } {
  if (a.decision === "decline") return { grant: [], revoke: ["PARTICIPATION", "MEDIA", "SCOUT_VISIBLE"] };
  const grant: ConsentScope[] = ["PARTICIPATION"];
  const revoke: ConsentScope[] = [];
  (a.media ? grant : revoke).push("MEDIA");
  (a.scoutVisible ? grant : revoke).push("SCOUT_VISIBLE");
  return { grant, revoke };
}

export type ConsentLinkState = "valid" | "expired" | "answered" | "invalid";

export function consentLinkState(
  req: { expiresAt: Date; respondedAt: Date | null; guardianPhone: string } | null,
  currentGuardianPhone: string | null,
  now: Date,
): ConsentLinkState {
  if (!req || req.guardianPhone !== currentGuardianPhone) return "invalid";
  if (req.respondedAt) return "answered";
  if (req.expiresAt.getTime() <= now.getTime()) return "expired";
  return "valid";
}

/** لا نرسل لولي الأمر أكثر من رابط في اليوم */
export const CONSENT_RESEND_COOLDOWN_MS = 24 * 3_600_000;

export type ResendCandidate = {
  hasParticipation: boolean;
  latest: { createdAt: Date; expiresAt: Date; sentAt: Date | null; respondedAt: Date | null; declined: boolean } | null;
};

export type ResendReason = "none" | "failed" | "expired" | "pending";

/**
 * هل نعيد إرسال رابط الموافقة لهذا اللاعب؟
 * لا نعيد لمن وافق، ولا لمن رفض (قراره محترم)، ولا لمن وصله رابط خلال آخر 24 ساعة.
 */
export function resendReason(c: ResendCandidate, now: Date): ResendReason | null {
  if (c.hasParticipation) return null;
  const l = c.latest;
  if (!l) return "none";
  if (l.respondedAt) return null; // رفض، أو وافق ثم سُحبت الموافقة
  if (!l.sentAt) return "failed";
  if (l.expiresAt.getTime() <= now.getTime()) return "expired";
  if (now.getTime() - l.createdAt.getTime() >= CONSENT_RESEND_COOLDOWN_MS) return "pending";
  return null;
}
