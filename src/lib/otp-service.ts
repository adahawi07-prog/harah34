// إرسال رموز التحقق والتحقق منها (قاعدة البيانات + الرسائل)
import type { User } from "@prisma/client";
import { db } from "./db.ts";
import { generateOtpCode, hmac, safeEqualHex } from "./secrets.ts";
import { checkChallenge, decideSend, OTP_POLICY } from "./otp.ts";
import { getSmsProvider } from "./sms/index.ts";
import { smsText } from "./sms/messages.ts";
import { maskPhone, normalizeSaudiPhone } from "./phone.ts";
import { shouldBootstrapAdmin } from "./access.ts";
import { audit } from "./audit.ts";

export type OtpResult = { ok: true } | { ok: false; status: 400 | 429 | 502; message: string; retryAfterSec?: number };

const codeHash = (phone: string, code: string) => hmac(`otp:${phone}:${code}`);

export async function requestOtp(phone: string, ip: string, now = new Date()): Promise<OtpResult> {
  const ipHash = hmac(`ip:${ip}`);
  const since = new Date(now.getTime() - 3_600_000);
  const [phoneSends, ipSends] = await Promise.all([
    db.otpChallenge.findMany({ where: { phone, createdAt: { gt: since } }, select: { createdAt: true } }),
    db.otpChallenge.findMany({ where: { ipHash, createdAt: { gt: since } }, select: { createdAt: true } }),
  ]);
  const decision = decideSend(phoneSends.map((s) => s.createdAt), ipSends.map((s) => s.createdAt), now);
  if (!decision.ok) return { ok: false, status: 429, message: decision.message, retryAfterSec: decision.retryAfterSec };

  const code = generateOtpCode();
  // رمز واحد صالح لكل رقم: نُبطل الرموز السابقة
  await db.otpChallenge.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: now } });
  const challenge = await db.otpChallenge.create({
    data: { phone, ipHash, codeHash: codeHash(phone, code), expiresAt: new Date(now.getTime() + OTP_POLICY.ttlMs) },
  });

  try {
    await getSmsProvider().send(phone, smsText.otp(code));
  } catch (err) {
    console.error(`[otp] فشل إرسال الرمز إلى ${maskPhone(phone)}:`, (err as Error).message);
    await db.otpChallenge.update({ where: { id: challenge.id }, data: { consumedAt: now } });
    return { ok: false, status: 502, message: "تعذّر إرسال الرسالة، حاول بعد قليل" };
  }
  return { ok: true };
}

export type VerifyResult = { ok: true; user: User; isNew: boolean } | { ok: false; message: string };

export async function verifyOtp(phone: string, code: string, now = new Date()): Promise<VerifyResult> {
  const challenge = await db.otpChallenge.findFirst({
    where: { phone, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  const state = checkChallenge(challenge, now);
  if (!state.ok) {
    if (state.burn && challenge) await db.otpChallenge.update({ where: { id: challenge.id }, data: { consumedAt: now } });
    return { ok: false, message: state.message };
  }

  // زيادة العداد قبل المقارنة، وبشرط ألا يكون الرمز استُهلك في طلب متزامن
  const bumped = await db.otpChallenge.updateMany({
    where: { id: challenge!.id, consumedAt: null, attempts: { lt: OTP_POLICY.maxAttempts } },
    data: { attempts: { increment: 1 } },
  });
  if (bumped.count === 0) return { ok: false, message: "اطلب رمزًا جديدًا" };

  if (!safeEqualHex(codeHash(phone, code), challenge!.codeHash)) {
    const left = OTP_POLICY.maxAttempts - challenge!.attempts - 1;
    return { ok: false, message: left > 0 ? `الرمز غير صحيح، باقي ${left} محاولات` : "تجاوزت عدد المحاولات، اطلب رمزًا جديدًا" };
  }

  const consumed = await db.otpChallenge.updateMany({ where: { id: challenge!.id, consumedAt: null }, data: { consumedAt: now } });
  if (consumed.count === 0) return { ok: false, message: "اطلب رمزًا جديدًا" };

  // أول دخول ينشئ حساب مسؤول فريق. الأدوار الأخرى (مدرب، كشّاف، إدارة) تمنحها الإدارة.
  const existing = await db.user.findUnique({ where: { phone } });
  let user = existing ?? (await db.user.create({ data: { phone, name: "", role: "TEAM_MANAGER" } }));

  const configured = process.env.INITIAL_ADMIN_PHONE ? normalizeSaudiPhone(process.env.INITIAL_ADMIN_PHONE) : null;
  if (user.role !== "ADMIN" && shouldBootstrapAdmin(configured, phone, await db.user.count({ where: { role: "ADMIN" } }))) {
    user = await db.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    await audit(db, user.id, "user.role", "User", user.id, { from: existing?.role ?? null, to: "ADMIN", reason: "INITIAL_ADMIN_PHONE" });
  }
  return { ok: true, user, isNew: !existing };
}
