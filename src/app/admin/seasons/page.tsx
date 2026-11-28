import Link from "next/link";
import { db } from "@/lib/db";
import ActionForm from "@/components/ActionForm";
import { createSeason } from "../actions";
import { dateFmt } from "../labels";

export const dynamic = "force-dynamic";

export default async function AdminSeasons() {
  const seasons = await db.season.findMany({
    orderBy: { startDate: "desc" },
    include: { _count: { select: { teams: true, matches: true } } },
  });
  const now = new Date();

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-black">المواسم</h1>
      <ul className="grid gap-3 md:grid-cols-2">
        {seasons.map((s) => {
          const open = s.startDate <= now && s.endDate >= now;
          return (
            <li key={s.id}>
              <Link href={`/admin/seasons/${s.id}`} className="card block space-y-1 hover:border-pitch">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-xl font-bold">{s.name}</p>
                  {open && <span className="rounded-full bg-pitch/15 px-2 py-0.5 text-xs font-bold text-pitch-text">مفتوح</span>}
                </div>
                <p className="text-sm text-muted">{s.region} · {dateFmt.format(s.startDate)} – {dateFmt.format(s.endDate)}</p>
                <p className="text-sm">{s._count.teams} فريق · {s._count.matches} مباراة</p>
              </Link>
            </li>
          );
        })}
      </ul>

      <section className="space-y-3">
        <h2 className="text-2xl font-black">موسم جديد</h2>
        <ActionForm action={createSeason} className="card grid gap-3 md:grid-cols-5 md:items-end" resetOnSuccess>
          <label className="md:col-span-2">
            <span className="label">اسم الموسم</span>
            <input name="name" className="input" placeholder="دوري جازان 2027" required />
          </label>
          <label>
            <span className="label">المنطقة</span>
            <input name="region" className="input" defaultValue="جازان" required />
          </label>
          <label>
            <span className="label">من</span>
            <input name="startDate" type="date" className="input" required />
          </label>
          <label>
            <span className="label">إلى</span>
            <input name="endDate" type="date" className="input" required />
          </label>
          <button className="btn md:col-span-5 md:justify-self-start">إنشاء الموسم</button>
        </ActionForm>
        <p className="text-sm text-muted">تسجيل الفرق يفتح تلقائيًا للموسم الذي يقع اليوم بين تاريخيه.</p>
      </section>
    </div>
  );
}
