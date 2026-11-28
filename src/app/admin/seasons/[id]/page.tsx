import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { AGE_GROUPS } from "@/lib/constants";
import { STATUS_LABELS, allowedTransitions } from "@/lib/match";
import { toRiyadhLocal } from "@/lib/admin-validation";
import ActionForm from "@/components/ActionForm";
import { adminMatchStatus, advance, assignMatch, generateSchedule } from "../../actions";
import { NATIONAL_REGION, NEXT_STAGE, QUALIFY_COUNT, STAGE_LABELS } from "@/lib/stages";
import { stageGroups } from "@/lib/stage-service";
import type { Stage } from "@prisma/client";

export const dynamic = "force-dynamic";

const STATUS_ACTION = { LIVE: "إعادة فتح", FINISHED: "إنهاء", SCHEDULED: "إرجاع لم تبدأ", CANCELLED: "إلغاء" } as const;

export default async function AdminSeason({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const season = await db.season.findUnique({ where: { id } });
  if (!season) notFound();

  const isNational = season.region === NATIONAL_REGION;
  const [matches, coaches, approvedTeams, regionalSeasons] = await Promise.all([
    db.match.findMany({
      where: { seasonId: id },
      orderBy: [{ stage: "asc" }, { governorate: "asc" }, { ageGroup: "asc" }, { round: "asc" }],
      include: { homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } } },
    }),
    db.user.findMany({ where: { role: "COACH", coachProfile: { verified: true } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.team.count({ where: { seasonId: id, status: "APPROVED" } }),
    isNational ? db.season.findMany({ where: { region: { not: NATIONAL_REGION } }, orderBy: { startDate: "desc" } }) : Promise.resolve([]),
  ]);
  const stagesHere = (["NEIGHBORHOOD", "GOVERNORATE", "REGION", "NATIONAL"] as Stage[]).filter((st) => matches.some((m) => m.stage === st));
  const stageSummaries = await Promise.all(stagesHere.map(async (st) => ({ stage: st, groups: await stageGroups([id], st) })));

  const groups = new Map<string, typeof matches>();
  for (const m of matches) {
    const key = `${STAGE_LABELS[m.stage]} · ${m.governorate} · ${AGE_GROUPS[m.ageGroup].label}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">{season.name}</h1>
        <p className="text-muted">{approvedTeams} فريق معتمد · {matches.length} مباراة · {matches.filter((m) => !m.coachId).length} بلا مدرب</p>
      </div>

      <ActionForm action={generateSchedule.bind(null, id)} className="card flex flex-wrap items-center gap-3"
        confirm="ستُنشأ قرعة لكل محافظة وفئة فيها فريقان معتمدان أو أكثر، وتُضاف مباريات الفرق المعتمدة بعد القرعة. متأكد؟">
        <button className="btn">توليد القرعة</button>
        <span className="text-sm text-muted">المباريات الموجودة لا تتغير. الفريق المعتمد بعد القرعة تُضاف مبارياته في جولات جديدة.</span>
      </ActionForm>

      <section className="card space-y-4">
        <h2 className="text-2xl font-black">التأهل للمراحل التالية</h2>
        {stageSummaries.length === 0 && !isNational && <p className="text-muted">ولّد القرعة أولًا.</p>}
        {stageSummaries.map(({ stage, groups }) => {
          const next = NEXT_STAGE[stage];
          return (
            <div key={stage} className="space-y-2 border-b border-line pb-4 last:border-0">
              <h3 className="text-lg font-black">{STAGE_LABELS[stage]}</h3>
              <ul className="space-y-1 text-sm">
                {groups.map((g) => (
                  <li key={g.groupName + g.ageGroup}>
                    <b>{g.groupName} · {AGE_GROUPS[g.ageGroup].label}</b>:{" "}
                    {g.complete
                      ? next
                        ? <>تأهل {g.qualified.map((tid) => g.teams.get(tid)?.name).join("، ")}</>
                        : <>البطل <b className="text-pitch-text">{g.teams.get(g.rows[0]?.teamId)?.name}</b></>
                      : <span className="text-muted">لم تكتمل (المتصدر الآن: {g.teams.get(g.rows[0]?.teamId)?.name ?? "—"})</span>}
                  </li>
                ))}
              </ul>
              {next && next !== "NATIONAL" && (
                <ActionForm action={advance.bind(null, id, stage)} className="flex flex-wrap items-center gap-3"
                  confirm={`إنشاء مباريات ${STAGE_LABELS[next]} من المجموعات المكتملة؟`}>
                  <button className="btn !px-4 !py-2 text-sm">تأهيل إلى {STAGE_LABELS[next]} (أفضل {QUALIFY_COUNT[stage]})</button>
                </ActionForm>
              )}
              {stage === "REGION" && <p className="text-sm text-muted">أبطال المنطقة يتأهلون للنهائيات من صفحة الموسم الوطني («{NATIONAL_REGION}»).</p>}
            </div>
          );
        })}
        {isNational && (
          <ActionForm action={advance.bind(null, id, "REGION")} className="space-y-2" confirm="إنشاء مباريات النهائيات الوطنية من أبطال المناطق؟">
            <p className="font-bold">مواسم المناطق المشاركة في النهائيات:</p>
            {regionalSeasons.map((rs) => (
              <label key={rs.id} className="flex items-center gap-2">
                <input type="checkbox" name="sources" value={rs.id} className="size-4" /> {rs.name} ({rs.region})
              </label>
            ))}
            <button className="btn !px-4 !py-2 text-sm">تأهيل أبطال المناطق للنهائيات</button>
          </ActionForm>
        )}
      </section>

      {coaches.length === 0 && <p className="card text-red-800">لا يوجد مدربون معتمدون بعد. اعتمد مدربين من صفحة «المدربون والكشّافون».</p>}

      {[...groups].map(([group, list]) => (
        <section key={group} className="space-y-3">
          <h2 className="text-2xl font-black">{group}</h2>
          <ul className="space-y-3">
            {list.map((m) => (
              <li key={m.id} className="card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">
                    <span className="text-sm font-normal text-muted">الجولة {m.round} · </span>
                    {m.homeTeam.name} {m.homeScore !== null ? `${m.homeScore} – ${m.awayScore}` : "ضد"} {m.awayTeam.name}
                  </p>
                  <span className="flex items-center gap-2 text-sm">
                    <span className="rounded-full bg-paper px-2 py-0.5 font-bold">{STATUS_LABELS[m.status]}</span>
                    <Link href={`/coach/matches/${m.id}`} className="text-pitch-text underline">صفحة المباراة</Link>
                  </span>
                </div>
                <ActionForm action={assignMatch.bind(null, m.id)} className="grid gap-2 md:grid-cols-[1.2fr_1fr_1.2fr_auto] md:items-end">
                  <label>
                    <span className="label text-sm">المدرب</span>
                    <select name="coachId" defaultValue={m.coachId ?? ""} className="input">
                      <option value="">بدون مدرب</option>
                      {coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="label text-sm">الموعد (بتوقيت السعودية)</span>
                    <input name="scheduledAt" type="datetime-local" className="input" defaultValue={m.scheduledAt ? toRiyadhLocal(m.scheduledAt) : ""} />
                  </label>
                  <label>
                    <span className="label text-sm">الملعب</span>
                    <input name="venue" className="input" defaultValue={m.venue ?? ""} />
                  </label>
                  <button className="btn !px-4 !py-2 text-sm">حفظ</button>
                </ActionForm>
                <div className="flex flex-wrap gap-2">
                  {allowedTransitions(m.status, "ADMIN").filter((s) => s !== "LIVE" || m.status === "FINISHED").map((to) => (
                    <ActionForm key={to} action={adminMatchStatus.bind(null, m.id, to)} confirm={`${STATUS_ACTION[to]} المباراة؟`} className="flex flex-wrap items-center gap-2">
                      <button className="rounded-full px-3 py-1 text-sm ring-1 ring-line">{STATUS_ACTION[to]}</button>
                    </ActionForm>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
