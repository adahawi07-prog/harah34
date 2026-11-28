import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { POSITIONS } from "@/lib/constants";
import { summarizeRatings } from "@/lib/rating";
import ActionForm from "@/components/ActionForm";
import { createList, deleteList, removeFromList } from "../actions";
import ScoutTabs from "../ScoutTabs";

export const dynamic = "force-dynamic";

export default async function ListsPage() {
  const user = await requirePageRole("/scouts/lists", "SCOUT");
  const lists = await db.shortlist.findMany({
    where: { scoutId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      items: {
        orderBy: { addedAt: "desc" },
        include: {
          player: {
            select: {
              id: true, fullName: true, birthYear: true, position: true, idVerified: true,
              team: { select: { name: true, status: true } },
              consents: { where: { revokedAt: null }, select: { scope: true } },
              evaluations: { select: { technical: true, physical: true, tactical: true, discipline: true } },
            },
          },
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <ScoutTabs />
      <h1 className="text-4xl font-black">قوائمي المختصرة</h1>
      <p className="text-muted">قوائمك خاصة بك، لا يراها أحد غيرك.</p>
      <ActionForm action={createList} className="card flex flex-wrap items-end gap-3" resetOnSuccess>
        <label className="min-w-48 flex-1">
          <span className="label">قائمة جديدة</span>
          <input name="name" className="input" placeholder="مثال: حراس مرمى 2010" required maxLength={60} />
        </label>
        <button className="btn">إنشاء</button>
      </ActionForm>

      {lists.length === 0 && <p className="card text-muted">لا توجد قوائم بعد. أضف لاعبين من ملفاتهم.</p>}
      {lists.map((l) => (
        <section key={l.id} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-black">{l.name} <span className="text-base font-normal text-muted">({l.items.length})</span></h2>
            <ActionForm action={deleteList.bind(null, l.id)} confirm={`حذف قائمة «${l.name}»؟`} className="flex items-center gap-2">
              <button className="text-sm text-red-800 underline">حذف القائمة</button>
            </ActionForm>
          </div>
          {l.items.length === 0 ? (
            <p className="card text-sm text-muted">القائمة فارغة.</p>
          ) : (
            <ul className="card divide-y divide-line !p-0">
              {l.items.map((it) => {
                const p = it.player;
                const scopes = new Set(p.consents.map((c) => c.scope));
                // إذا سحب ولي الأمر الموافقة لا نعرض بيانات اللاعب
                const available = p.team.status === "APPROVED" && scopes.has("PARTICIPATION") && scopes.has("SCOUT_VISIBLE");
                const rating = summarizeRatings(p.evaluations).overall;
                return (
                  <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                    {available ? (
                      <div>
                        <Link href={`/players/${p.id}`} className="font-bold underline decoration-line underline-offset-4">{p.fullName}</Link>
                        {p.idVerified && <span className="mr-2 text-xs font-bold text-pitch-text">✓ موثّق</span>}
                        <p className="text-muted">مواليد {p.birthYear} · {POSITIONS[p.position]} · {p.team.name} · التقييم {rating ?? "—"}</p>
                        {it.note && <p className="mt-1">ملاحظتك: {it.note}</p>}
                      </div>
                    ) : (
                      <p className="text-muted">لاعب لم يعد متاحًا للكشّافين (سحب ولي الأمر الموافقة).</p>
                    )}
                    <ActionForm action={removeFromList.bind(null, it.id)} className="flex items-center gap-2">
                      <button className="text-red-800 underline">إزالة</button>
                    </ActionForm>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
