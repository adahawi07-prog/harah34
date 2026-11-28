import { db } from "@/lib/db";
import { computeStandings } from "@/lib/standings";
import { AGE_GROUPS, JAZAN_GOVERNORATES, type AgeGroupKey } from "@/lib/constants";
import { NEXT_STAGE, QUALIFY_COUNT, STAGE_LABELS } from "@/lib/stages";
import type { Stage } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function StandingsPage({
  searchParams,
}: {
  searchParams: Promise<{ governorate?: string; ageGroup?: string; stage?: string }>;
}) {
  const sp = await searchParams;
  const stage = (Object.keys(STAGE_LABELS) as Stage[]).includes(sp.stage as Stage) ? (sp.stage as Stage) : "NEIGHBORHOOD";
  const ageGroup = ((Object.keys(AGE_GROUPS) as string[]).includes(sp.ageGroup ?? "") ? sp.ageGroup : "U2009_2011") as AgeGroupKey;

  // المجموعات: المحافظات في أول مرحلتين، ثم أسماء المناطق والنهائيات من المباريات
  const groupOptions: string[] =
    stage === "NEIGHBORHOOD" || stage === "GOVERNORATE"
      ? [...JAZAN_GOVERNORATES]
      : (await db.match.findMany({ where: { stage }, distinct: ["governorate"], select: { governorate: true } })).map((m) => m.governorate);
  const governorate = sp.governorate && groupOptions.includes(sp.governorate) ? sp.governorate : groupOptions[0] ?? "";

  const matches = await db.match.findMany({
    where: { governorate, ageGroup, stage, status: "FINISHED", homeScore: { not: null }, awayScore: { not: null } },
    select: { homeTeamId: true, awayTeamId: true, homeScore: true, awayScore: true },
  });
  const teams =
    stage === "NEIGHBORHOOD"
      ? await db.team.findMany({ where: { governorate, ageGroup, status: "APPROVED" }, select: { id: true, name: true } })
      : await db.team.findMany({
          where: { OR: [{ homeMatches: { some: { stage, governorate, ageGroup } } }, { awayMatches: { some: { stage, governorate, ageGroup } } }] },
          select: { id: true, name: true },
        });
  const rows = computeStandings(
    teams,
    matches.map((m) => ({ ...m, homeScore: m.homeScore!, awayScore: m.awayScore! })),
  );
  const qualify = QUALIFY_COUNT[stage] ?? (stage === "NATIONAL" ? 1 : 0);

  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black">الترتيب</h1>

      <form className="card flex flex-wrap items-end gap-3">
        <label>
          <span className="label">المرحلة</span>
          <select name="stage" defaultValue={stage} className="input">
            {(Object.entries(STAGE_LABELS) as [Stage, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label>
          <span className="label">{stage === "REGION" ? "المنطقة" : stage === "NATIONAL" ? "المجموعة" : "المحافظة"}</span>
          <select name="governorate" defaultValue={governorate} className="input">
            {groupOptions.map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
        <label>
          <span className="label">الفئة العمرية</span>
          <select name="ageGroup" defaultValue={ageGroup} className="input">
            {Object.entries(AGE_GROUPS).map(([k, g]) => <option key={k} value={k}>{g.label}</option>)}
          </select>
        </label>
        <button className="btn">عرض</button>
      </form>

      {rows.length === 0 ? (
        <p className="card text-muted">لا توجد فرق في هذه المرحلة والمجموعة والفئة حتى الآن.</p>
      ) : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full text-right">
            <thead className="bg-ink text-paper">
              <tr>
                {["#", "الفريق", "لعب", "فاز", "تعادل", "خسر", "له", "عليه", "الفارق", "النقاط"].map((h) => (
                  <th key={h} className="px-3 py-3 font-display">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.teamId} className={`border-b border-line ${i < qualify ? "bg-pitch/5" : ""}`}>
                  <td className={`px-3 py-3 font-bold ${i < qualify ? "border-r-4 border-pitch" : ""}`}>{i + 1}</td>
                  <td className="px-3 py-3 font-bold">{r.teamName}</td>
                  <td className="px-3 py-3">{r.played}</td>
                  <td className="px-3 py-3">{r.won}</td>
                  <td className="px-3 py-3">{r.drawn}</td>
                  <td className="px-3 py-3">{r.lost}</td>
                  <td className="px-3 py-3">{r.goalsFor}</td>
                  <td className="px-3 py-3">{r.goalsAgainst}</td>
                  <td className="px-3 py-3" dir="ltr">{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                  <td className="px-3 py-3 font-display text-lg font-black text-pitch-text">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {qualify > 0 && (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-muted">
              <span className="inline-block h-4 w-1 bg-pitch" />
              {NEXT_STAGE[stage] ? `مراكز التأهل إلى ${STAGE_LABELS[NEXT_STAGE[stage]!]}` : "البطل"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
