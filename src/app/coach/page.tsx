import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** قائمة مباريات المدرب المسندة إليه */
export default async function CoachHome() {
  const user = await requirePageRole("/coach", "COACH");
  const profile = user.role === "ADMIN" ? null : await db.coachProfile.findUnique({ where: { userId: user.id } });
  if (user.role !== "ADMIN" && !profile?.verified) {
    return (
      <div className="card space-y-2">
        <h1 className="text-3xl font-black">حسابك بانتظار الاعتماد</h1>
        <p className="text-muted">لا يمكنك إدارة المباريات أو التقييم حتى تتحقق الإدارة من رخصتك.</p>
      </div>
    );
  }
  const matches = await db.match.findMany({
    where: user.role === "ADMIN" ? {} : { coachId: user.id },
    include: { homeTeam: true, awayTeam: true, _count: { select: { evaluations: true } } },
    orderBy: [{ round: "asc" }],
    take: 50,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black">مبارياتي</h1>
      {matches.length === 0 && <p className="card text-muted">ما فيه مباريات مسندة لك حاليًا.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {matches.map((m) => (
          <li key={m.id} className="card flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">الجولة {m.round} · {m.governorate}</p>
              <p className="font-display text-lg font-bold">
                {m.homeTeam.name} {m.status === "FINISHED" ? `${m.homeScore} – ${m.awayScore}` : "ضد"} {m.awayTeam.name}
              </p>
              <p className="text-sm text-muted">تقييمات مسجلة: {m._count.evaluations}</p>
            </div>
            <Link href={`/coach/matches/${m.id}`} className="btn !px-4 !py-2 text-sm">قيّم اللاعبين</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
