// التأهل إلى المراحل التالية وإنشاء مبارياتها
import type { AgeGroup, Stage } from "@prisma/client";
import { db } from "./db.ts";
import { roundRobin } from "./schedule.ts";
import { computeStandings } from "./standings.ts";
import { groupComplete, nextGroupName, NEXT_STAGE, QUALIFY_COUNT, qualifiers } from "./stages.ts";

type GroupKey = string; // `${groupName}|${ageGroup}`

/** ترتيب مجموعات مرحلة في موسم، مع المتأهلين من المكتملة منها */
export async function stageGroups(seasonIds: string[], stage: Stage) {
  const matches = await db.match.findMany({
    where: { seasonId: { in: seasonIds }, stage },
    include: { homeTeam: { select: { id: true, name: true, governorate: true, region: true } }, awayTeam: { select: { id: true, name: true, governorate: true, region: true } } },
  });
  const groups = new Map<GroupKey, typeof matches>();
  for (const m of matches) {
    const k = `${m.governorate}|${m.ageGroup}`;
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  return [...groups].map(([key, ms]) => {
    const [groupName, ageGroup] = key.split("|") as [string, AgeGroup];
    const teams = new Map<string, { id: string; name: string; governorate: string; region: string }>();
    for (const m of ms) {
      teams.set(m.homeTeam.id, m.homeTeam);
      teams.set(m.awayTeam.id, m.awayTeam);
    }
    const finished = ms.filter((m) => m.status === "FINISHED" && m.homeScore !== null && m.awayScore !== null);
    const rows = computeStandings([...teams.values()], finished.map((m) => ({ homeTeamId: m.homeTeamId, awayTeamId: m.awayTeamId, homeScore: m.homeScore!, awayScore: m.awayScore! })));
    const complete = groupComplete(ms);
    const count = QUALIFY_COUNT[stage] ?? 0;
    return { groupName, ageGroup, rows, complete, teams, qualified: complete ? qualifiers(rows, count) : [] };
  });
}

/**
 * ينشئ مباريات المرحلة التالية من المجموعات المكتملة. المجموعة غير المكتملة تُتجاوز،
 * والمجموعة التالية التي لها مباريات مسبقًا لا تتغير. يمكن تشغيله أكثر من مرة.
 * @param targetSeasonId موسم مباريات المرحلة الجديدة (نفس الموسم، أو الموسم الوطني للنهائيات)
 */
export async function advanceStage(sourceSeasonIds: string[], from: Stage, targetSeasonId: string) {
  const next = NEXT_STAGE[from];
  if (!next) return { created: 0, groups: [] as string[], incomplete: [] as string[], waiting: [] as string[] };
  const groups = from === "REGION" ? await regionChampionGroups(sourceSeasonIds) : await stageGroups(sourceSeasonIds, from);
  const incomplete = groups.filter((g) => !g.complete).map((g) => g.groupName);

  // تجميع المتأهلين حسب مجموعة المرحلة التالية
  const nextGroups = new Map<GroupKey, Set<string>>();
  for (const g of groups.filter((x) => x.complete)) {
    for (const teamId of g.qualified) {
      const t = g.teams.get(teamId)!;
      const k = `${nextGroupName(next, t)}|${g.ageGroup}`;
      nextGroups.set(k, (nextGroups.get(k) ?? new Set()).add(teamId));
    }
  }

  let created = 0;
  const done: string[] = [];
  const waiting: string[] = [];
  for (const [k, teamIds] of nextGroups) {
    const [groupName, ageGroup] = k.split("|") as [string, AgeGroup];
    const exists = await db.match.count({ where: { seasonId: targetSeasonId, stage: next, governorate: groupName, ageGroup } });
    if (exists > 0) continue;
    if (teamIds.size < 2) {
      // متأهل وحيد: ينتظر بقية المجموعات، أو يتأهل مباشرة إذا لم تبق مجموعات
      waiting.push(groupName);
      continue;
    }
    const fixtures = roundRobin([...teamIds]);
    await db.match.createMany({ data: fixtures.map((f) => ({ ...f, seasonId: targetSeasonId, stage: next, governorate: groupName, ageGroup })) });
    created += fixtures.length;
    done.push(groupName);
  }
  return { created, groups: done, incomplete, waiting };
}

/**
 * أبطال المناطق للنهائيات: بطل مرحلة المنطقة إن لُعبت، وإلا فبطل المحافظة إذا كانت
 * المنطقة فيها محافظة واحدة فقط مكتملة لهذه الفئة (فلا حاجة لمرحلة منطقة).
 */
async function regionChampionGroups(seasonIds: string[]) {
  const [region, gov] = await Promise.all([stageGroups(seasonIds, "REGION"), stageGroups(seasonIds, "GOVERNORATE")]);
  const result = [...region];
  const covered = new Set(region.map((g) => `${[...g.teams.values()][0]?.region}|${g.ageGroup}`));
  const byRegion = new Map<string, typeof gov>();
  for (const g of gov) {
    const r = [...g.teams.values()][0]?.region ?? "";
    const k = `${r}|${g.ageGroup}`;
    byRegion.set(k, [...(byRegion.get(k) ?? []), g]);
  }
  for (const [k, list] of byRegion) {
    if (covered.has(k) || list.length !== 1) continue;
    const only = list[0];
    result.push({ ...only, qualified: only.complete ? qualifiers(only.rows, 1) : [] });
  }
  return result;
}
