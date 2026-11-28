// طلبات تواصل الكشّافين عبر ولي الأمر
import type { User } from "@prisma/client";
import { db } from "./db.ts";
import { audit } from "./audit.ts";
import { appUrl } from "./consent-service.ts";
import { canSendContact, validateContactMessage } from "./contact.ts";
import { relationTo } from "./player-access.ts";
import { playerContext, viewerFor } from "./player-service.ts";
import { notify, sendSms } from "./notify.ts";
import { smsNotify } from "./sms/messages.ts";
import { formatSaudiPhone } from "./phone.ts";

export type Outcome = { ok: true } | { ok: false; error: string };

export async function sendContactRequest(scout: User, playerId: string, rawMessage: string): Promise<Outcome> {
  const ctx = await playerContext(playerId);
  if (!ctx || relationTo(await viewerFor(scout), ctx) !== "scout") return { ok: false, error: "لا يمكنك التواصل بخصوص هذا اللاعب" };
  const v = validateContactMessage(rawMessage);
  if ("error" in v) return { ok: false, error: v.error };

  const since = new Date(Date.now() - 86_400_000);
  const [pending, sentToday] = await Promise.all([
    db.scoutContactRequest.count({ where: { scoutId: scout.id, playerId, status: "PENDING" } }),
    db.scoutContactRequest.count({ where: { scoutId: scout.id, createdAt: { gt: since } } }),
  ]);
  const blocked = canSendContact({ hasPending: pending > 0, sentToday });
  if (blocked) return { ok: false, error: blocked };

  const [player, profile] = await Promise.all([
    db.player.findUniqueOrThrow({ where: { id: playerId }, select: { fullName: true, guardianPhone: true } }),
    db.scoutProfile.findUnique({ where: { userId: scout.id }, select: { organization: true } }),
  ]);
  const req = await db.scoutContactRequest.create({ data: { scoutId: scout.id, playerId, message: v.message } });
  await audit(db, scout.id, "contact.request", "Player", playerId, { requestId: req.id });

  const org = profile?.organization ?? "جهة رياضية";
  const firstName = player.fullName.split(" ")[0];
  const guardianUser = await db.user.findUnique({ where: { phone: player.guardianPhone }, select: { id: true } });
  if (guardianUser) {
    await notify(guardianUser.id, { title: "طلب تواصل من كشّاف", body: `${org} يطلب التواصل بخصوص ${firstName}`, link: "/guardian" });
  }
  await sendSms(player.guardianPhone, smsNotify.contactRequest(org, firstName, `${appUrl()}/guardian`));
  return { ok: true };
}

/** ولي الأمر يرد. عند القبول نرسل له رقم الكشّاف، ولا نعطي الكشّاف رقمه. */
export async function respondContactRequest(guardian: User, requestId: string, accept: boolean): Promise<Outcome> {
  const req = await db.scoutContactRequest.findUnique({
    where: { id: requestId },
    include: {
      player: { select: { fullName: true, guardianPhone: true } },
      scout: { select: { id: true, name: true, phone: true, scoutProfile: { select: { organization: true } } } },
    },
  });
  if (!req || req.player.guardianPhone !== guardian.phone) return { ok: false, error: "الطلب غير موجود" };
  if (req.status !== "PENDING") return { ok: false, error: "سبق الرد على هذا الطلب" };

  const claimed = await db.scoutContactRequest.updateMany({
    where: { id: requestId, status: "PENDING" },
    data: { status: accept ? "ACCEPTED" : "DECLINED", respondedAt: new Date() },
  });
  if (claimed.count === 0) return { ok: false, error: "سبق الرد على هذا الطلب" };
  await audit(db, guardian.id, accept ? "contact.accept" : "contact.decline", "Player", req.playerId, { requestId });

  const org = req.scout.scoutProfile?.organization ?? "";
  if (accept) {
    await sendSms(guardian.phone, smsNotify.contactAcceptedGuardian(req.scout.name, org, formatSaudiPhone(req.scout.phone), req.player.fullName.split(" ")[0]));
    await notify(req.scout.id,
      { title: "وافق ولي الأمر على التواصل", body: `أرسلنا رقمك لولي أمر ${req.player.fullName}، وسيتواصل معك.`, link: `/players/${req.playerId}` },
      { sms: smsNotify.contactAcceptedScout(req.player.fullName) });
  } else {
    await notify(req.scout.id, { title: "اعتذر ولي الأمر عن التواصل", body: `بخصوص ${req.player.fullName}.`, link: `/players/${req.playerId}` });
  }
  return { ok: true };
}
