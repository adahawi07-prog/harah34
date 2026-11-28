import Link from "next/link";
import type { ApprovalStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { AGE_GROUPS } from "@/lib/constants";
import { APPROVAL_LABELS, badge } from "../labels";

export const dynamic = "force-dynamic";

const FILTERS: (ApprovalStatus | "ALL")[] = ["PENDING", "APPROVED", "REJECTED", "ALL"];

export default async function AdminTeams({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const raw = (await searchParams).status;
  const status = (FILTERS as string[]).includes(raw ?? "") ? (raw as ApprovalStatus | "ALL") : "PENDING";

  const teams = await db.team.findMany({
    where: status === "ALL" ? {} : { status },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true, name: true, governorate: true, neighborhood: true, ageGroup: true, status: true,
      season: { select: { name: true } },
      _count: { select: { players: true } },
      players: { where: { consents: { some: { scope: "PARTICIPATION", revokedAt: null } } }, select: { id: true } },
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-black">الفرق</h1>
      <div className="flex flex-wrap gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link key={f} href={`/admin/teams?status=${f}`} className={`rounded-full px-3 py-1 ${f === status ? "bg-ink text-paper" : "border border-line"}`}>
            {f === "ALL" ? "الكل" : APPROVAL_LABELS[f]}
          </Link>
        ))}
      </div>
      {teams.length === 0 && <p className="card text-muted">لا توجد فرق هنا.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {teams.map((t) => (
          <li key={t.id}>
            <Link href={`/admin/teams/${t.id}`} className="card block space-y-1 hover:border-pitch">
              <div className="flex items-start justify-between gap-2">
                <p className="font-display text-xl font-bold">{t.name}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${badge(t.status)}`}>{APPROVAL_LABELS[t.status]}</span>
              </div>
              <p className="text-sm text-muted">{t.neighborhood}، {t.governorate} · {AGE_GROUPS[t.ageGroup].label} · {t.season.name}</p>
              <p className="text-sm">
                وافق أولياء أمور <b>{t.players.length}</b> من {t._count.players} لاعبين
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
