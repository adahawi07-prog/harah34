import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { POSITIONS } from "@/lib/constants";
import EvaluationForm from "./EvaluationForm";

export const dynamic = "force-dynamic";

export default async function MatchEvaluationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageRole(`/coach/matches/${id}`, "COACH");
  // لا يظهر في التقييم إلا من وافق ولي أمره على المشاركة
  const consented = { where: { consents: { some: { scope: "PARTICIPATION" as const, revokedAt: null } } }, orderBy: { fullName: "asc" as const } };
  const match = await db.match.findUnique({
    where: { id },
    include: {
      homeTeam: { include: { players: consented, _count: { select: { players: true } } } },
      awayTeam: { include: { players: consented, _count: { select: { players: true } } } },
    },
  });
  if (!match) notFound();
  if (user.role !== "ADMIN") {
    if (match.coachId !== user.id) redirect("/forbidden");
    const profile = await db.coachProfile.findUnique({ where: { userId: user.id } });
    if (!profile?.verified) redirect("/coach");
  }
  const pending =
    match.homeTeam._count.players + match.awayTeam._count.players - match.homeTeam.players.length - match.awayTeam.players.length;

  const toRow = (teamName: string) => (p: { id: string; fullName: string; position: keyof typeof POSITIONS }) => ({
    id: p.id,
    name: p.fullName,
    position: POSITIONS[p.position],
    team: teamName,
  });

  const players = [
    ...match.homeTeam.players.map(toRow(match.homeTeam.name)),
    ...match.awayTeam.players.map(toRow(match.awayTeam.name)),
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-muted">الجولة {match.round} · {match.governorate}</p>
        <h1 className="text-3xl font-black">
          {match.homeTeam.name} ضد {match.awayTeam.name}
        </h1>
      </div>
      {pending > 0 && (
        <p className="card text-muted">{pending} لاعب لا يظهرون هنا لأن أولياء أمورهم لم يوافقوا على المشاركة بعد.</p>
      )}
      <EvaluationForm matchId={match.id} players={players} />
    </div>
  );
}
