// سياسة رموز التحقق (منطق خالص بدون قاعدة بيانات)

export const OTP_POLICY = {
  ttlMs: 5 * 60_000, // صلاحية الرمز 5 دقائق
  maxAttempts: 5, // محاولات الإدخال لكل رمز
  cooldownMs: 60_000, // دقيقة بين كل طلبين لنفس الرقم
  maxPerPhonePerHour: 5,
  maxPerIpPerHour: 20,
} as const;

export type SendDecision = { ok: true } | { ok: false; retryAfterSec: number; message: string };

/**
 * هل نرسل رمزًا جديدًا؟
 * @param phoneSends أوقات الطلبات لهذا الرقم خلال آخر ساعة
 * @param ipSends أوقات الطلبات من هذا العنوان خلال آخر ساعة
 */
export function decideSend(phoneSends: Date[], ipSends: Date[], now: Date): SendDecision {
  const hourAgo = now.getTime() - 3_600_000;
  const phoneRecent = phoneSends.map((d) => d.getTime()).filter((t) => t > hourAgo).sort((a, b) => b - a);
  const ipRecent = ipSends.map((d) => d.getTime()).filter((t) => t > hourAgo).sort((a, b) => a - b);

  if (phoneRecent[0] !== undefined && now.getTime() - phoneRecent[0] < OTP_POLICY.cooldownMs) {
    const retryAfterSec = Math.ceil((OTP_POLICY.cooldownMs - (now.getTime() - phoneRecent[0])) / 1000);
    return { ok: false, retryAfterSec, message: `انتظر ${retryAfterSec} ثانية قبل طلب رمز جديد` };
  }
  if (phoneRecent.length >= OTP_POLICY.maxPerPhonePerHour) {
    const oldest = phoneRecent[phoneRecent.length - 1];
    const retryAfterSec = Math.ceil((oldest + 3_600_000 - now.getTime()) / 1000);
    return { ok: false, retryAfterSec, message: "طلبت رموزًا كثيرة لهذا الرقم، حاول بعد ساعة" };
  }
  if (ipRecent.length >= OTP_POLICY.maxPerIpPerHour) {
    const retryAfterSec = Math.ceil((ipRecent[0] + 3_600_000 - now.getTime()) / 1000);
    return { ok: false, retryAfterSec, message: "طلبات كثيرة من هذا الجهاز، حاول لاحقًا" };
  }
  return { ok: true };
}

export type ChallengeState = { attempts: number; expiresAt: Date; consumedAt: Date | null };

export type VerifyDecision = { ok: true } | { ok: false; message: string; burn: boolean };

/** حالة الرمز قبل مقارنته: منتهي؟ مستخدم؟ استنفد المحاولات؟ */
export function checkChallenge(c: ChallengeState | null, now: Date): VerifyDecision {
  if (!c || c.consumedAt) return { ok: false, message: "اطلب رمزًا جديدًا", burn: false };
  if (c.expiresAt.getTime() <= now.getTime()) return { ok: false, message: "انتهت صلاحية الرمز، اطلب رمزًا جديدًا", burn: true };
  if (c.attempts >= OTP_POLICY.maxAttempts) return { ok: false, message: "تجاوزت عدد المحاولات، اطلب رمزًا جديدًا", burn: true };
  return { ok: true };
}

/** يقبل الرمز بالأرقام العربية أو الهندية ويرجع 6 خانات أو null */
export function normalizeOtpInput(input: string): string | null {
  const latin = input.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  const digits = latin.replace(/\s/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}
