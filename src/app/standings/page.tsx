import { db } from "@/lib/db";
import { computeStandings } from "@/lib/standings";
import { AGE_GROUPS, JAZAN_GOVERNORATES, type AgeGroupKey } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function StandingsPage({
  searchParams,
}: {
  searchParams: Promise<{ governorate?: string; ageGroup?: string }>;
}) {
  const sp = await searchParams;
  const governorate = sp.governorate ?? JAZAN_GOVERNORATES[0];
  const ageGroup = (sp.ageGroup ?? "U2009_2011") as AgeGroupKey;

  const teams = await db.team.findMany({
    where: { governorate, ageGroup, status: "APPROVED" },
    select: { id: true, name: true },
  });
  const matches = await db.match.findMany({
    where: { governorate, ageGroup, status: "FINISHED", homeScore: { not: null }, awayScore: { not: null } },
    select: { homeTeamId: true, awayTeamId: true, homeScore: true, awayScore: true },
  });
  const rows = computeStandings(
    teams,
    matches.map((m) => ({ ...m, homeScore: m.homeScore!, awayScore: m.awayScore! })),
  );

  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black">الترتيب</h1>

      <form className="card flex flex-wrap items-end gap-3">
        <label>
          <span className="label">المحافظة</span>
          <select name="governorate" defaultValue={governorate} className="input">
            {JAZAN_GOVERNORATES.map((g) => <option key={g}>{g}</option>)}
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
        <p className="card text-muted">ما فيه فرق معتمدة في هذي المحافظة والفئة حتى الآن.</p>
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
                <tr key={r.teamId} className="border-b border-line">
                  <td className="px-3 py-3 font-bold">{i + 1}</td>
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
        </div>
      )}
    </div>
  );
}
