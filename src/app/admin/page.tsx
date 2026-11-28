import Link from "next/link";
import { db } from "@/lib/db";
import { AUDIT_LABELS, dateTimeFmt } from "./labels";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const [pendingTeams, coachApps, scoutApps, unassigned, failedSms, log] = await Promise.all([
    db.team.count({ where: { status: "PENDING" } }),
    db.coachProfile.count({ where: { verified: false, rejectedAt: null } }),
    db.scoutProfile.count({ where: { verified: false, rejectedAt: null } }),
    db.match.count({ where: { coachId: null, status: { in: ["SCHEDULED", "LIVE"] } } }),
    db.consentRequest.count({ where: { sentAt: null, respondedAt: null } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 15, include: { actor: { select: { name: true } } } }),
  ]);

  const cards = [
    { n: pendingTeams, label: "فرق بانتظار الاعتماد", href: "/admin/teams?status=PENDING" },
    { n: coachApps + scoutApps, label: "طلبات مدربين وكشّافين", href: "/admin/people" },
    { n: unassigned, label: "مباريات بلا مدرب", href: "/admin/seasons" },
    { n: failedSms, label: "روابط موافقة لم تُرسل", href: "/admin/teams" },
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-4xl font-black">لوحة الإدارة</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className={`card block ${c.n > 0 ? "!border-gold" : ""}`}>
            <p className="font-display text-4xl font-black">{c.n}</p>
            <p className="text-sm text-muted">{c.label}</p>
          </Link>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-2xl font-black">آخر التعديلات</h2>
        {log.length === 0 ? (
          <p className="card text-muted">لا توجد تعديلات بعد.</p>
        ) : (
          <ul className="card divide-y divide-line !p-0">
            {log.map((l) => (
              <li key={l.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <b>{AUDIT_LABELS[l.action] ?? l.action}</b> · {l.actor.name || "بدون اسم"}
                </span>
                <span className="text-muted">{dateTimeFmt.format(l.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
