import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { STATUS_LABELS } from "@/lib/match";

export const dynamic = "force-dynamic";

const timeFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" });

/** قائمة مباريات المدرب المسندة إليه */
export default async function CoachHome() {
  const user = await requirePageRole("/coach", "COACH");
  const profile = user.role === "ADMIN" ? null : await db.coachProfile.findUnique({ where: { userId: user.id } });
  if (user.role !== "ADMIN" && !profile?.verified) {
    return (
      <div className="card space-y-2">
        <h1 className="text-3xl font-black">حسابك بانتظار الاعتماد</h1>
        <p className="text-muted">
          {profile ? "لا يمكنك إدارة المباريات أو التقييم حتى تتحقق الإدارة من رخصتك." : "ارفع رخصتك من صفحة طلب الاعتماد لتراجعها الإدارة."}
        </p>
        <Link href="/apply" className="btn">{profile ? "عرض طلبي" : "طلب اعتماد"}</Link>
      </div>
    );
  }
  const matches = await db.match.findMany({
    where: user.role === "ADMIN" ? {} : { coachId: user.id },
    include: { homeTeam: true, awayTeam: true, _count: { select: { evaluations: true } } },
    orderBy: [{ status: "asc" }, { scheduledAt: "asc" }, { round: "asc" }],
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
              <p className="text-sm text-muted">
                الجولة {m.round} · {m.governorate} · <b className={m.status === "LIVE" ? "text-pitch-text" : ""}>{STATUS_LABELS[m.status]}</b>
                {m.scheduledAt && ` · ${timeFmt.format(m.scheduledAt)}`}
              </p>
              <p className="font-display text-lg font-bold">
                {m.homeTeam.name} {m.homeScore !== null ? `${m.homeScore} – ${m.awayScore}` : "ضد"} {m.awayTeam.name}
              </p>
              <p className="text-sm text-muted">تقييمات مسجلة: {m._count.evaluations}</p>
            </div>
            <Link href={`/coach/matches/${m.id}`} className="btn !px-4 !py-2 text-sm">{m.status === "LIVE" ? "إدارة المباراة" : "فتح"}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
