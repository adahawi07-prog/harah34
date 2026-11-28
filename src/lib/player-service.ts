// تحميل ملف اللاعب وسياق الصلاحيات
import type { User } from "@prisma/client";
import { db } from "./db.ts";
import type { PlayerContext, Viewer } from "./player-access.ts";
import { subscriptionActive } from "./subscription.ts";

export async function viewerFor(user: User | null): Promise<Viewer | null> {
  if (!user) return null;
  const [coach, scout] = await Promise.all([
    user.role === "COACH" ? db.coachProfile.findUnique({ where: { userId: user.id }, select: { verified: true } }) : null,
    user.role === "SCOUT" ? db.scoutProfile.findUnique({ where: { userId: user.id }, select: { verified: true, subscribedTo: true } }) : null,
  ]);
  return {
    id: user.id, role: user.role, phone: user.phone,
    coachVerified: !!coach?.verified, scoutVerified: !!scout?.verified,
    scoutActive: !!scout && subscriptionActive(scout.subscribedTo),
  };
}

export async function playerContext(playerId: string): Promise<(PlayerContext & { teamId: string }) | null> {
  const p = await db.player.findUnique({
    where: { id: playerId },
    select: {
      guardianPhone: true,
      teamId: true,
      team: { select: { managerId: true, status: true } },
      consents: { where: { revokedAt: null }, select: { scope: true } },
    },
  });
  if (!p) return null;
  const matches = await db.match.findMany({
    where: { OR: [{ homeTeamId: p.teamId }, { awayTeamId: p.teamId }], coachId: { not: null } },
    select: { coachId: true },
    distinct: ["coachId"],
  });
  return {
    teamId: p.teamId,
    guardianPhone: p.guardianPhone,
    teamManagerId: p.team.managerId,
    teamApproved: p.team.status === "APPROVED",
    coachIds: matches.map((m) => m.coachId!),
    scopes: p.consents.map((c) => c.scope),
  };
}

export async function loadPlayerProfile(playerId: string) {
  return db.player.findUnique({
    where: { id: playerId },
    select: {
      id: true,
      fullName: true,
      birthYear: true,
      position: true,
      isCaptain: true,
      idVerified: true,
      idVerifiedAt: true,
      guardianPhone: true,
      teamId: true,
      team: { select: { id: true, name: true, neighborhood: true, governorate: true, ageGroup: true } },
      evaluations: {
        select: {
          technical: true, physical: true, tactical: true, discipline: true, notes: true, matchId: true,
          match: {
            select: {
              round: true, scheduledAt: true, homeTeamId: true,
              homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } },
            },
          },
          createdAt: true,
        },
      },
      events: { select: { type: true, matchId: true } },
      media: {
        where: { status: "READY" },
        orderBy: { createdAt: "desc" },
        select: { id: true, kind: true, caption: true, createdAt: true, uploadedById: true, match: { select: { round: true } } },
      },
    },
  });
}
