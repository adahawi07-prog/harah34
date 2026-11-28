// إنشاء طلبات موافقة ولي الأمر وإرسالها، وتسجيل الرد
import { db } from "./db.ts";
import { randomToken, sha256 } from "./secrets.ts";
import { CONSENT_LINK_TTL_MS, consentChanges, consentLinkState, type ConsentAnswer } from "./consent.ts";
import { getSmsProvider } from "./sms/index.ts";
import { smsText } from "./sms/messages.ts";
import { maskPhone } from "./phone.ts";

export function appUrl(): string {
  const url = process.env.APP_URL;
  if (!url && process.env.NODE_ENV === "production") throw new Error("APP_URL غير مضبوط");
  return (url ?? "http://localhost:3000").replace(/\/$/, "");
}

/** ينشئ رابط موافقة لكل لاعب ويرسله لجوال ولي أمره. فشل الإرسال لا يُفشل التسجيل. */
export async function sendConsentRequests(
  teamName: string,
  players: { id: string; fullName: string; guardianPhone: string }[],
  now = new Date(),
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  for (const p of players) {
    const token = randomToken();
    const req = await db.consentRequest.create({
      data: {
        tokenHash: sha256(token),
        playerId: p.id,
        guardianPhone: p.guardianPhone,
        expiresAt: new Date(now.getTime() + CONSENT_LINK_TTL_MS),
      },
    });
    try {
      const firstName = p.fullName.split(/\s+/)[0];
      await getSmsProvider().send(p.guardianPhone, smsText.consent(firstName, teamName, `${appUrl()}/consent/${token}`));
      await db.consentRequest.update({ where: { id: req.id }, data: { sentAt: new Date() } });
      sent++;
    } catch (err) {
      console.error(`[consent] فشل الإرسال إلى ${maskPhone(p.guardianPhone)}:`, (err as Error).message);
      failed++;
    }
  }
  return { sent, failed };
}

export async function findConsentRequest(token: string) {
  const req = await db.consentRequest.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      player: {
        select: {
          fullName: true,
          birthYear: true,
          guardianPhone: true,
          team: { select: { name: true, governorate: true, neighborhood: true } },
          consents: { where: { revokedAt: null }, select: { scope: true } },
        },
      },
    },
  });
  const state = consentLinkState(req, req?.player.guardianPhone ?? null, new Date());
  return { req, state };
}

export type RespondResult = { ok: true } | { ok: false; status: 404 | 409 | 410; message: string };

export async function respondToConsent(token: string, answer: ConsentAnswer): Promise<RespondResult> {
  const { req, state } = await findConsentRequest(token);
  if (state === "invalid" || !req) return { ok: false, status: 404, message: "الرابط غير صحيح" };
  if (state === "expired") return { ok: false, status: 410, message: "انتهت صلاحية الرابط، تواصل مع مسؤول الفريق لإرسال رابط جديد" };
  if (state === "answered") return { ok: false, status: 409, message: "تم تسجيل ردك على هذا الرابط مسبقًا" };

  const { grant, revoke } = consentChanges(answer);
  const now = new Date();
  const outcome = await db.$transaction(async (tx) => {
    // الرابط لمرة واحدة: نحجزه أولًا حتى لا يُسجَّل ردّان متزامنان
    const claimed = await tx.consentRequest.updateMany({
      where: { id: req.id, respondedAt: null },
      data: { respondedAt: now, declined: answer.decision === "decline" },
    });
    if (claimed.count === 0) throw new Error("ALREADY_ANSWERED");
    for (const scope of grant) {
      await tx.guardianConsent.upsert({
        where: { playerId_scope: { playerId: req.playerId, scope } },
        update: { revokedAt: null, grantedAt: now, guardianPhone: req.guardianPhone },
        create: { playerId: req.playerId, scope, guardianPhone: req.guardianPhone, grantedAt: now },
      });
    }
    await tx.guardianConsent.updateMany({
      where: { playerId: req.playerId, scope: { in: revoke }, revokedAt: null },
      data: { revokedAt: now },
    });
    return "saved" as const;
  }).catch((err: Error) => {
    if (err.message !== "ALREADY_ANSWERED") throw err;
    return "answered" as const;
  });
  if (outcome === "answered") return { ok: false, status: 409, message: "تم تسجيل ردك على هذا الرابط مسبقًا" };
  return { ok: true };
}
