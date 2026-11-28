import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireRole } from "@/lib/auth";
import { roundRobin } from "@/lib/schedule";

/**
 * توليد قرعة دوري الحارة لموسم: لكل محافظة ولكل فئة عمرية، قرعة دور واحد بين الفرق المعتمدة.
 * الإدارة فقط. لا يعيد إنشاء مجموعة سبق توليد مبارياتها.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole("ADMIN");
    const { id: seasonId } = await params;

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
    const skipped: string[] = [];
    for (const [key, groupTeams] of groups) {
      const [governorate, ageGroup] = key.split("|") as [string, (typeof teams)[number]["ageGroup"]];
      const existing = await db.match.count({ where: { seasonId, governorate, ageGroup, stage: "NEIGHBORHOOD" } });
      if (existing > 0) {
        skipped.push(key);
        continue;
      }
      const fixtures = roundRobin(groupTeams.map((t) => t.id));
      await db.match.createMany({
        data: fixtures.map((f) => ({ ...f, seasonId, governorate, ageGroup, stage: "NEIGHBORHOOD" as const })),
      });
      created += fixtures.length;
    }

    return NextResponse.json({ created, skippedGroups: skipped });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
}
