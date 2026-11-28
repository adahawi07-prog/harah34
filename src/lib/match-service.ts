// تسجيل أحداث المباراة ونتيجتها (قاعدة البيانات + سجل التدقيق)
import type { MatchStatus, User } from "@prisma/client";
import { db } from "./db.ts";
import { audit } from "./audit.ts";
import { canEditEvents, canTransition, scoreFromEvents, validateNewEvent, type NewEvent } from "./match.ts";

export type ServiceResult = { ok: true } | { ok: false; error: string };

/** المدرب المسند للمباراة والمعتمد، أو الإدارة */
export async function loadMatchForStaff(matchId: string, user: User) {
  const match = await db.match.findUnique({ where: { id: matchId } });
  if (!match) return { error: "المباراة غير موجودة" } as const;
  if (user.role !== "ADMIN") {
    if (user.role !== "COACH" || match.coachId !== user.id) return { error: "هذه المباراة غير مسندة لك" } as const;
    const profile = await db.coachProfile.findUnique({ where: { userId: user.id } });
    if (!profile?.verified) return { error: "حسابك كمدرب لم يُعتمد بعد" } as const;
  }
  return { match } as const;
}

/** اللاعبون الموافَق على مشاركتهم في فريقي المباراة: playerId → teamId */
export async function eligiblePlayers(homeTeamId: string, awayTeamId: string) {
  const players = await db.player.findMany({
    where: {
      teamId: { in: [homeTeamId, awayTeamId] },
      consents: { some: { scope: "PARTICIPATION", revokedAt: null } },
    },
    select: { id: true, teamId: true },
  });
  return new Map(players.map((p) => [p.id, p.teamId]));
}

async function recomputeScore(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], matchId: string, homeTeamId: string, awayTeamId: string) {
  const events = await tx.matchEvent.findMany({ where: { matchId, type: "GOAL" }, select: { type: true, player: { select: { teamId: true } } } });
  const s = scoreFromEvents(events.map((e) => ({ type: e.type, playerTeamId: e.player.teamId })), homeTeamId, awayTeamId);
  await tx.match.update({ where: { id: matchId }, data: { homeScore: s.home, awayScore: s.away } });
  return s;
}

export async function addMatchEvent(matchId: string, user: User, e: NewEvent): Promise<ServiceResult> {
  const loaded = await loadMatchForStaff(matchId, user);
  if ("error" in loaded) return { ok: false, error: loaded.error! };
  const { match } = loaded;
  if (!canEditEvents(match.status)) return { ok: false, error: "ابدأ المباراة أولًا. لا تُسجّل الأحداث إلا والمباراة جارية" };

  const err = validateNewEvent(e, await eligiblePlayers(match.homeTeamId, match.awayTeamId));
  if (err) return { ok: false, error: err };

  await db.$transaction(async (tx) => {
    const main = await tx.matchEvent.create({
      data: { matchId, playerId: e.playerId, type: e.type, minute: e.minute ?? null, createdById: user.id },
    });
    if (e.assistPlayerId) {
      await tx.matchEvent.create({
        data: { matchId, playerId: e.assistPlayerId, type: "ASSIST", minute: e.minute ?? null, relatedEventId: main.id, createdById: user.id },
      });
    }
    const score = e.type === "GOAL" ? await recomputeScore(tx, matchId, match.homeTeamId, match.awayTeamId) : undefined;
    await audit(tx, user.id, "match.event.add", "Match", matchId, {
      eventId: main.id, type: e.type, playerId: e.playerId, assistPlayerId: e.assistPlayerId ?? null, minute: e.minute ?? null, score,
    });
  });
  return { ok: true };
}

export async function deleteMatchEvent(matchId: string, eventId: string, user: User): Promise<ServiceResult> {
  const loaded = await loadMatchForStaff(matchId, user);
  if ("error" in loaded) return { ok: false, error: loaded.error! };
  const { match } = loaded;
  if (!canEditEvents(match.status)) return { ok: false, error: "لا يمكن تعديل أحداث مباراة غير جارية" };

  const event = await db.matchEvent.findFirst({ where: { id: eventId, matchId } });
  if (!event) return { ok: false, error: "الحدث غير موجود" };
  // صناعة الهدف تُحذف مع الهدف؛ حذفها وحدها مسموح
  await db.$transaction(async (tx) => {
    await tx.matchEvent.delete({ where: { id: eventId } });
    const score = event.type === "GOAL" ? await recomputeScore(tx, matchId, match.homeTeamId, match.awayTeamId) : undefined;
    await audit(tx, user.id, "match.event.delete", "Match", matchId, {
      eventId, type: event.type, playerId: event.playerId, minute: event.minute, score,
    });
  });
  return { ok: true };
}

export async function setMatchStatus(matchId: string, to: MatchStatus, user: User): Promise<ServiceResult> {
  const loaded = await loadMatchForStaff(matchId, user);
  if ("error" in loaded) return { ok: false, error: loaded.error! };
  const { match } = loaded;
  if (!canTransition(match.status, to, user.role)) return { ok: false, error: "لا يمكن تغيير حالة المباراة بهذا الشكل" };

  await db.$transaction(async (tx) => {
    // المباراة الجارية تبدأ بنتيجة 0–0 لتظهر للجمهور، والمنتهية تثبت نتيجتها من الأهداف
    if (to === "LIVE" || to === "FINISHED") await recomputeScore(tx, matchId, match.homeTeamId, match.awayTeamId);
    if (to === "SCHEDULED" || to === "CANCELLED") {
      await tx.match.update({ where: { id: matchId }, data: { homeScore: null, awayScore: null } });
    }
    await tx.match.update({ where: { id: matchId }, data: { status: to } });
    await audit(tx, user.id, "match.status", "Match", matchId, { from: match.status, to });
  });
  return { ok: true };
}
