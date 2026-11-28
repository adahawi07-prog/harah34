import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { POSITIONS } from "@/lib/constants";
import { EVENT_LABELS, STATUS_LABELS, allowedTransitions, canEditEvents } from "@/lib/match";
import ActionForm from "@/components/ActionForm";
import EvaluationForm from "./EvaluationForm";
import EventForm from "./EventForm";
import { addEvent, changeStatus, removeEvent } from "./actions";

export const dynamic = "force-dynamic";

const timeFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" });

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageRole(`/coach/matches/${id}`, "COACH");
  // لا يظهر في التسجيل والتقييم إلا من وافق ولي أمره على المشاركة
  const consented = { where: { consents: { some: { scope: "PARTICIPATION" as const, revokedAt: null } } }, orderBy: { fullName: "asc" as const } };
  const match = await db.match.findUnique({
    where: { id },
    include: {
      homeTeam: { include: { players: consented, _count: { select: { players: true } } } },
      awayTeam: { include: { players: consented, _count: { select: { players: true } } } },
      events: { orderBy: [{ minute: "asc" }, { createdAt: "asc" }], include: { player: { select: { fullName: true, teamId: true } } } },
    },
  });
  if (!match) notFound();
  if (user.role !== "ADMIN") {
    if (match.coachId !== user.id) redirect("/forbidden");
    const profile = await db.coachProfile.findUnique({ where: { userId: user.id } });
    if (!profile?.verified) redirect("/coach");
  }
  const { homeTeam: home, awayTeam: away } = match;
  const pending = home._count.players + away._count.players - home.players.length - away.players.length;
  const live = canEditEvents(match.status);
  const transitions = allowedTransitions(match.status, user.role);

  const toRow = (teamName: string) => (p: { id: string; fullName: string; position: keyof typeof POSITIONS }) => ({
    id: p.id,
    name: p.fullName,
    position: POSITIONS[p.position],
    team: teamName,
  });
  const players = [...home.players.map(toRow(home.name)), ...away.players.map(toRow(away.name))];
  const eventPlayers = [...home.players, ...away.players].map((p) => ({ id: p.id, name: p.fullName, teamId: p.teamId }));
  const assistOf = new Map(match.events.filter((e) => e.relatedEventId).map((e) => [e.relatedEventId!, e.player.fullName]));

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-ink px-5 py-6 text-center text-paper">
        <p className="text-sm text-muted-dark">
          الجولة {match.round} · {match.governorate}
          {match.scheduledAt && ` · ${timeFmt.format(match.scheduledAt)}`}
          {match.venue && ` · ${match.venue}`}
        </p>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <p className="font-display text-xl font-bold">{home.name}</p>
          <p className="font-display text-5xl font-black text-gold" dir="ltr">
            {match.awayScore ?? "–"} : {match.homeScore ?? "–"}
          </p>
          <p className="font-display text-xl font-bold">{away.name}</p>
        </div>
        <p className={`mt-3 inline-block rounded-full px-3 py-1 text-sm font-bold ${live ? "bg-pitch text-paper" : "bg-paper/10"}`}>
          {live && "● "}{STATUS_LABELS[match.status]}
        </p>
      </section>

      <div className="flex flex-wrap gap-3">
        {transitions.includes("LIVE") && (
          <ActionForm action={changeStatus.bind(null, id, "LIVE")} className="flex flex-wrap items-center gap-2"
            confirm={match.status === "FINISHED" ? "إعادة فتح المباراة تسمح بتعديل الأحداث والنتيجة. متأكد؟" : undefined}>
            <button className="btn text-lg">{match.status === "FINISHED" ? "إعادة فتح المباراة" : "ابدأ المباراة"}</button>
          </ActionForm>
        )}
        {transitions.includes("FINISHED") && (
          <ActionForm action={changeStatus.bind(null, id, "FINISHED")} className="flex flex-wrap items-center gap-2"
            confirm={`إنهاء المباراة بنتيجة ${home.name} ${match.homeScore ?? 0} – ${match.awayScore ?? 0} ${away.name}؟ لن تستطيع تعديلها بعد ذلك.`}>
            <button className="btn !bg-ink text-lg">إنهاء المباراة</button>
          </ActionForm>
        )}
      </div>
      {match.status === "FINISHED" && user.role !== "ADMIN" && (
        <p className="text-sm text-muted">النتيجة ثابتة. لتصحيح خطأ تواصل مع الإدارة لإعادة فتح المباراة.</p>
      )}

      {pending > 0 && (
        <p className="card text-sm text-muted">{pending} لاعب لا يظهرون هنا لأن أولياء أمورهم لم يوافقوا على المشاركة بعد.</p>
      )}

      {live && <EventForm action={addEvent.bind(null, id)} teams={[{ id: home.id, name: home.name }, { id: away.id, name: away.name }]} players={eventPlayers} />}

      {match.events.some((e) => e.type !== "ASSIST") && (
        <section className="space-y-2">
          <h2 className="text-2xl font-black">أحداث المباراة</h2>
          <ul className="card divide-y divide-line !p-0">
            {match.events.filter((e) => e.type !== "ASSIST").map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <span>
                  <span className="inline-block w-10 font-bold text-muted">{e.minute != null ? `${e.minute}'` : "—"}</span>
                  {e.type === "GOAL" ? "⚽" : e.type === "YELLOW_CARD" ? "🟨" : "🟥"} <Link href={`/players/${e.playerId}`} className="font-bold">{e.player.fullName}</Link>
                  <span className="text-sm text-muted"> · {e.player.teamId === home.id ? home.name : away.name}</span>
                  {assistOf.has(e.id) && <span className="block pr-10 text-sm text-muted">صناعة: {assistOf.get(e.id)}</span>}
                </span>
                {live && (
                  <ActionForm action={removeEvent.bind(null, id, e.id)} confirm={`حذف ${EVENT_LABELS[e.type]} ${e.player.fullName}؟`} className="flex items-center">
                    <button className="text-sm text-red-800 underline">حذف</button>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-2xl font-black">تقييم اللاعبين</h2>
        <EvaluationForm matchId={match.id} players={players} />
      </section>
    </div>
  );
}
