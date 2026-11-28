import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { POSITIONS } from "@/lib/constants";
import EvaluationForm from "./EvaluationForm";

export const dynamic = "force-dynamic";

export default async function MatchEvaluationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const match = await db.match.findUnique({
    where: { id },
    include: {
      homeTeam: { include: { players: { orderBy: { fullName: "asc" } } } },
      awayTeam: { include: { players: { orderBy: { fullName: "asc" } } } },
    },
  });
  if (!match) notFound();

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
      <EvaluationForm matchId={match.id} players={players} />
    </div>
  );
}
