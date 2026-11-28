import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { AGE_GROUPS, EVALUATION_CRITERIA, POSITIONS, type CriterionKey } from "@/lib/constants";
import { CONSENT_SCOPES } from "@/lib/consent";
import { formatSaudiPhone } from "@/lib/phone";
import { canViewMedia, relationTo } from "@/lib/player-access";
import { loadPlayerProfile, playerContext, viewerFor } from "@/lib/player-service";
import { ratingTrend, summarizeRatings, trendDelta } from "@/lib/rating";
import ActionForm from "@/components/ActionForm";
import { setIdVerified } from "../actions";
import RatingTrend from "./RatingTrend";
import MediaUploader from "./MediaUploader";
import DeleteMedia from "./DeleteMedia";
import ScoutPanel from "./ScoutPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", day: "numeric", month: "short" });

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageRole(`/players/${id}`);
  const [player, ctx, viewer] = await Promise.all([loadPlayerProfile(id), playerContext(id), viewerFor(user)]);
  if (!player || !ctx) notFound();
  const rel = relationTo(viewer, ctx);
  if (!rel) redirect("/forbidden");
  const showMedia = canViewMedia(rel, ctx);

  const evals = player.evaluations.map((e) => {
    const opponent = e.match.homeTeamId === player.teamId ? e.match.awayTeam.name : e.match.homeTeam.name;
    return { ...e, matchDate: e.match.scheduledAt ?? e.createdAt, round: e.match.round, opponent };
  });
  const summary = summarizeRatings(evals);
  const trend = ratingTrend(evals);
  const delta = trendDelta(trend);
  const count = (type: string, matchId?: string) => player.events.filter((e) => e.type === type && (!matchId || e.matchId === matchId)).length;
  const matchesPlayed = new Set([...player.evaluations.map((e) => e.matchId), ...player.events.map((e) => e.matchId)]).size;

  // مباريات يمكن للمشاهد الرفع لها
  const uploadMatches = ctx.scopes.includes("MEDIA") && (rel === "admin" || rel === "coach")
    ? await db.match.findMany({
        where: {
          OR: [{ homeTeamId: player.teamId }, { awayTeamId: player.teamId }],
          status: { not: "CANCELLED" },
          ...(rel === "coach" ? { coachId: user.id } : {}),
        },
        orderBy: { round: "asc" },
        select: { id: true, round: true, homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } } },
      })
    : [];

  const stats = [
    { n: summary.overall ?? "—", label: "متوسط التقييم", sub: summary.count ? `من ${summary.count} تقييمات` : "لا تقييمات بعد" },
    { n: matchesPlayed, label: "مباريات" },
    { n: count("GOAL"), label: "أهداف" },
    { n: count("ASSIST"), label: "صناعة" },
  ];

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-ink px-6 py-8 text-paper">
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-paper/10 px-3 py-1">{POSITIONS[player.position]}</span>
          {player.isCaptain && <span className="rounded-full bg-gold px-3 py-1 font-bold text-ink">الكابتن</span>}
          {player.idVerified ? (
            <span className="rounded-full bg-pitch px-3 py-1 font-bold">✓ الهوية والعمر موثّقان</span>
          ) : (
            <span className="rounded-full bg-paper/10 px-3 py-1 text-muted-dark">العمر غير موثّق بعد</span>
          )}
        </div>
        <h1 className="mt-3 text-4xl font-black md:text-5xl">{player.fullName}</h1>
        <p className="mt-2 text-muted-dark">
          مواليد {player.birthYear} · {AGE_GROUPS[player.team.ageGroup].label} · {player.team.name} ({player.team.neighborhood}، {player.team.governorate})
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <p className="font-display text-4xl font-black">{s.n}</p>
            <p className="font-bold">{s.label}</p>
            {s.sub && <p className="text-sm text-muted">{s.sub}</p>}
          </div>
        ))}
      </section>

      {summary.byCriterion && (
        <section className="card space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-black">تطور التقييم</h2>
            {delta !== null && (
              <p className={`text-sm font-bold ${delta > 0 ? "text-pitch-text" : delta < 0 ? "text-red-800" : "text-muted"}`}>
                {delta > 0 ? `▲ تحسّن ${delta}` : delta < 0 ? `▼ تراجع ${Math.abs(delta)}` : "ثابت"} بين أول مبارياته وآخرها
              </p>
            )}
          </div>
          {trend.length >= 2 ? (
            <RatingTrend points={trend.map((t) => ({ label: `الجولة ${t.round}`, sub: `ضد ${t.opponent} · ${dateFmt.format(t.date)}`, value: t.average }))} />
          ) : (
            <p className="text-muted">يظهر الرسم بعد مباراتين مقيّمتين على الأقل.</p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {(Object.entries(EVALUATION_CRITERIA) as [CriterionKey, string][]).map(([k, label]) => {
              const v = summary.byCriterion![k];
              return (
                <div key={k}>
                  <div className="flex justify-between text-sm"><span className="font-bold">{label}</span><span className="font-bold">{v}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-line">
                    <div className="h-full rounded-full bg-pitch-text" style={{ width: `${(v / 10) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {trend.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl font-black">المباريات</h2>
          <div className="card overflow-x-auto !p-0">
            <table className="w-full text-sm">
              <thead className="text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-2 text-right font-bold">المباراة</th>
                  <th className="px-2 py-2 font-bold">التقييم</th>
                  <th className="px-2 py-2 font-bold">أهداف</th>
                  <th className="px-2 py-2 font-bold">صناعة</th>
                </tr>
              </thead>
              <tbody>
                {[...trend].reverse().map((t) => (
                  <tr key={t.matchId} className="border-b border-line last:border-0">
                    <td className="px-4 py-2">الجولة {t.round} ضد {t.opponent} <span className="text-muted">· {dateFmt.format(t.date)}</span></td>
                    <td className="px-2 py-2 text-center font-bold">{t.average}</td>
                    <td className="px-2 py-2 text-center">{count("GOAL", t.matchId)}</td>
                    <td className="px-2 py-2 text-center">{count("ASSIST", t.matchId)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-2xl font-black">الصور والمقاطع</h2>
        {!showMedia ? (
          <p className="card text-muted">لا تظهر صور اللاعب ومقاطعه إلا بموافقة ولي أمره على النشر.</p>
        ) : (
          <>
            {!ctx.scopes.includes("MEDIA") && (
              <p className="card text-sm text-muted">موافقة النشر غير سارية، فلا يرى هذه الملفات إلا ولي الأمر والإدارة.</p>
            )}
            {player.media.length === 0 ? (
              <p className="text-muted">لا توجد صور أو مقاطع بعد.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {player.media.map((m) => (
                  <li key={m.id} className="card space-y-2 !p-3">
                    {m.kind === "video" ? (
                      <video src={`/api/media/${m.id}`} controls preload="metadata" playsInline className="aspect-video w-full rounded-xl bg-ink" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/media/${m.id}`} alt={m.caption ?? `صورة ${player.fullName}`} className="aspect-video w-full rounded-xl bg-ink object-cover" loading="lazy" />
                    )}
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span>
                        {m.caption}
                        {m.match && <span className="text-muted">{m.caption ? " · " : ""}الجولة {m.match.round}</span>}
                      </span>
                      {(rel === "admin" || rel === "guardian" || m.uploadedById === user.id) && <DeleteMedia id={m.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {uploadMatches.length > 0 && (
          <MediaUploader
            playerId={player.id}
            matches={uploadMatches.map((m) => ({ id: m.id, label: `الجولة ${m.round}: ${m.homeTeam.name} ضد ${m.awayTeam.name}` }))}
          />
        )}
      </section>

      {rel === "scout" && <ScoutPanel playerId={player.id} scoutId={user.id} />}

      {(rel === "admin" || rel === "guardian" || rel === "manager") && (
        <section className="card space-y-2 text-sm">
          <h2 className="text-xl font-black">موافقات ولي الأمر</h2>
          <p>
            {ctx.scopes.length ? ctx.scopes.map((s) => CONSENT_SCOPES[s].label).join("، ") : "لا توجد موافقات سارية"}
          </p>
          {rel === "guardian" && <Link href="/guardian" className="text-pitch-text underline">تعديل الموافقات</Link>}
        </section>
      )}

      {rel === "admin" && (
        <section className="card space-y-3 text-sm">
          <h2 className="text-xl font-black">للإدارة</h2>
          <p>جوال ولي الأمر: <span dir="ltr">{formatSaudiPhone(player.guardianPhone)}</span></p>
          <ActionForm action={setIdVerified.bind(null, player.id, !player.idVerified)} className="flex flex-wrap items-center gap-3"
            confirm={player.idVerified ? "إلغاء تأكيد الهوية؟" : `تأكدت من هوية ${player.fullName} وأنه من مواليد ${player.birthYear} من وثيقة رسمية؟`}>
            <button className={`btn !px-4 !py-2 text-sm ${player.idVerified ? "!bg-transparent !text-ink ring-1 ring-line" : ""}`}>
              {player.idVerified ? "إلغاء تأكيد الهوية" : "تأكيد الهوية والعمر"}
            </button>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
