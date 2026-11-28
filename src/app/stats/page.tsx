import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { AGE_GROUPS, POSITIONS, type AgeGroupKey, type PositionKey } from "@/lib/constants";
import { evaluationAverage } from "@/lib/rating";
import { STAGE_LABELS } from "@/lib/stages";
import { countBy, MIN_GROUP, percent, suppressedAverage } from "@/lib/stats";
import type { Stage } from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * لوحة الأرقام للجهات الرسمية والإدارة. أرقام مجمّعة فقط: لا أسماء ولا أرقام جوال،
 * والمتوسطات لا تظهر لمجموعة أقل من 5 لاعبين.
 */
export default async function StatsPage() {
  await requirePageRole("/stats", "OFFICIAL");
  const [teams, players, coachesVerified, scoutsVerified, finished, goals, contactsAccepted, stageMatches] = await Promise.all([
    db.team.findMany({ select: { status: true, governorate: true } }),
    db.player.findMany({
      select: {
        birthYear: true, position: true, idVerified: true,
        team: { select: { ageGroup: true, status: true } },
        consents: { where: { revokedAt: null }, select: { scope: true } },
        evaluations: { select: { technical: true, physical: true, tactical: true, discipline: true } },
      },
    }),
    db.coachProfile.count({ where: { verified: true } }),
    db.scoutProfile.count({ where: { verified: true } }),
    db.match.count({ where: { status: "FINISHED" } }),
    db.matchEvent.count({ where: { type: "GOAL" } }),
    db.scoutContactRequest.count({ where: { status: "ACCEPTED" } }),
    db.match.findMany({ select: { stage: true, homeTeamId: true, awayTeamId: true } }),
  ]);

  const approvedTeams = teams.filter((t) => t.status === "APPROVED");
  const active = players.filter((p) => p.team.status === "APPROVED" && p.consents.some((c) => c.scope === "PARTICIPATION"));
  const has = (p: (typeof players)[number], s: string) => p.consents.some((c) => c.scope === s);
  const complete = active.filter((p) => p.idVerified && p.evaluations.length > 0);

  const kpis = [
    { n: approvedTeams.length, label: "فرق معتمدة", sub: `من ${teams.length} مسجّلة` },
    { n: active.length, label: "لاعبون مشاركون", sub: `بموافقة أولياء الأمور، من ${players.length}` },
    { n: complete.length, label: "ملفات مكتملة", sub: "عمر موثّق وتقييم واحد على الأقل" },
    { n: coachesVerified, label: "مدربون معتمدون" },
    { n: finished, label: "مباريات لُعبت", sub: `الأهداف: ${goals}` },
    { n: scoutsVerified, label: "كشّافون معتمدون" },
    { n: contactsAccepted, label: "فرص تواصل مع أندية", sub: "طلبات وافق عليها أولياء الأمور" },
  ];

  const byGov = countBy(approvedTeams, (t) => t.governorate);
  const byAge = (Object.keys(AGE_GROUPS) as AgeGroupKey[]).map((k) => {
    const group = active.filter((p) => p.team.ageGroup === k);
    const avgs = group.filter((p) => p.evaluations.length).map((p) => p.evaluations.reduce((a, e) => a + evaluationAverage(e), 0) / p.evaluations.length);
    return { key: AGE_GROUPS[k].label, count: group.length, avg: suppressedAverage(avgs), evaluated: avgs.length };
  });
  const byPos = countBy(active, (p) => POSITIONS[p.position as PositionKey]);
  const stageTeams = (["NEIGHBORHOOD", "GOVERNORATE", "REGION", "NATIONAL"] as Stage[]).map((st) => ({
    key: STAGE_LABELS[st],
    count: new Set(stageMatches.filter((m) => m.stage === st).flatMap((m) => [m.homeTeamId, m.awayTeamId])).size,
  }));
  const consent = [
    { label: "المشاركة", v: percent(players.filter((p) => has(p, "PARTICIPATION")).length, players.length) },
    { label: "نشر الصور والمقاطع", v: percent(active.filter((p) => has(p, "MEDIA")).length, active.length) },
    { label: "الظهور للكشّافين", v: percent(active.filter((p) => has(p, "SCOUT_VISIBLE")).length, active.length) },
    { label: "العمر موثّق", v: percent(active.filter((p) => p.idVerified).length, active.length) },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-black">أرقام حارة 34</h1>
        <p className="text-muted">أرقام مجمّعة بلا أي بيانات شخصية. المتوسطات لا تظهر لمجموعة أقل من {MIN_GROUP} لاعبين.</p>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card">
            <p className="font-display text-4xl font-black">{k.n.toLocaleString("en-US")}</p>
            <p className="font-bold">{k.label}</p>
            {k.sub && <p className="text-sm text-muted">{k.sub}</p>}
          </div>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <Bars title="الفرق المعتمدة حسب المحافظة" rows={byGov} unit="فريق" />
        <Bars title="الفرق في كل مرحلة" rows={stageTeams} unit="فريق" />
        <Bars title="اللاعبون المشاركون حسب المركز" rows={byPos} unit="لاعب" />
        <section className="card space-y-3">
          <h2 className="text-xl font-black">الفئات العمرية</h2>
          <table className="w-full text-sm">
            <thead className="text-muted"><tr className="border-b border-line"><th className="py-2 text-right">الفئة</th><th>لاعبون</th><th>متوسط التقييم</th></tr></thead>
            <tbody>
              {byAge.map((a) => (
                <tr key={a.key} className="border-b border-line last:border-0">
                  <td className="py-2">{a.key}</td>
                  <td className="text-center font-bold">{a.count}</td>
                  <td className="text-center">{a.avg ?? <span className="text-muted">عدد غير كافٍ</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section className="card space-y-3">
        <h2 className="text-xl font-black">الموافقات والتوثيق</h2>
        <div className="grid gap-4 md:grid-cols-4">
          {consent.map((c) => (
            <div key={c.label}>
              <div className="flex justify-between text-sm"><span className="font-bold">{c.label}</span><span className="font-bold">{c.v}%</span></div>
              <div className="mt-1 h-2 rounded-full bg-line"><div className="h-full rounded-full bg-pitch-text" style={{ width: `${c.v}%` }} /></div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** أعمدة أفقية بلون واحد، وكل قيمة مكتوبة بجانب عمودها */
function Bars({ title, rows, unit }: { title: string; rows: { key: string; count: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="card space-y-3">
      <h2 className="text-xl font-black">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">لا توجد بيانات بعد.</p>
      ) : (
        <ul className="space-y-2" role="list">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-2 text-sm" title={`${r.key}: ${r.count} ${unit}`}>
              <span className="truncate">{r.key}</span>
              <span className="h-3 rounded-full bg-line">
                <span className="block h-full rounded-full bg-pitch-text" style={{ width: `${(r.count / max) * 100}%`, minWidth: r.count ? 6 : 0 }} />
              </span>
              <span className="text-left font-bold">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
