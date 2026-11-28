// توليد قرعة دوري الحارة لموسم
import { db } from "./db.ts";
import { missingFixtures, roundRobin } from "./schedule.ts";

/**
 * لكل محافظة ولكل فئة عمرية: قرعة دور واحد بين الفرق المعتمدة.
 * المجموعة التي لها قرعة لا تتغير مبارياتها، وإنما تُضاف مباريات الفرق المعتمدة بعد القرعة في جولات جديدة.
 */
export async function generateSeasonSchedule(seasonId: string) {
  const teams = await db.team.findMany({
    where: { seasonId, status: "APPROVED" },
    select: { id: true, governorate: true, ageGroup: true },
  });

  const groups = new Map<string, typeof teams>();
  for (const t of teams) {
    const key = `${t.governorate}|${t.ageGroup}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }

  let created = 0;
  let added = 0;
  const skipped: string[] = [];
  const tooSmall: string[] = [];
  for (const [key, groupTeams] of groups) {
    const [governorate, ageGroup] = key.split("|") as [string, (typeof teams)[number]["ageGroup"]];
    if (groupTeams.length < 2) {
      tooSmall.push(key);
      continue;
    }
    const existing = await db.match.findMany({
      where: { seasonId, governorate, ageGroup, stage: "NEIGHBORHOOD", status: { not: "CANCELLED" } },
      select: { homeTeamId: true, awayTeamId: true, round: true },
    });
    if (existing.length > 0) {
      const extra = missingFixtures(groupTeams.map((t) => t.id), existing, Math.max(...existing.map((m) => m.round)));
      if (extra.length === 0) skipped.push(key);
      else {
        await db.match.createMany({
          data: extra.map((f) => ({ ...f, seasonId, governorate, ageGroup, stage: "NEIGHBORHOOD" as const })),
        });
        added += extra.length;
      }
      continue;
    }
    const fixtures = roundRobin(groupTeams.map((t) => t.id));
    await db.match.createMany({
      data: fixtures.map((f) => ({ ...f, seasonId, governorate, ageGroup, stage: "NEIGHBORHOOD" as const })),
    });
    created += fixtures.length;
  }
  return { created, added, skippedGroups: skipped, tooSmallGroups: tooSmall };
}
