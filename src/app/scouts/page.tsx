import { db } from "@/lib/db";
import { AGE_GROUPS, JAZAN_GOVERNORATES, POSITIONS, type AgeGroupKey, type PositionKey } from "@/lib/constants";
import { summarizeRatings } from "@/lib/rating";
import { requirePageRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * بحث الكشّافين: يظهر فقط اللاعبون الذين وافق أولياء أمورهم على الظهور للكشّافين (SCOUT_VISIBLE).
 * لا يُعرض أي رقم جوال. التواصل يكون عبر طلب يصل لولي الأمر (المرحلة 4).
 */
export default async function ScoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ governorate?: string; ageGroup?: string; position?: string; minRating?: string }>;
}) {
  const user = await requirePageRole("/scouts", "SCOUT");
  if (user.role !== "ADMIN") {
    const profile = await db.scoutProfile.findUnique({ where: { userId: user.id } });
    if (!profile?.verified) {
      return (
        <div className="card space-y-2">
          <h1 className="text-3xl font-black">حسابك بانتظار الاعتماد</h1>
          <p className="text-muted">لا تظهر ملفات اللاعبين إلا للكشّافين الذين اعتمدتهم الإدارة.</p>
        </div>
      );
    }
  }
  const sp = await searchParams;
  const ageGroup = sp.ageGroup as AgeGroupKey | undefined;
  const position = sp.position as PositionKey | undefined;
  const minRating = Number(sp.minRating ?? 0);

  const players = await db.player.findMany({
    where: {
      position: position || undefined,
      AND: [
        { consents: { some: { scope: "SCOUT_VISIBLE", revokedAt: null } } },
        { consents: { some: { scope: "PARTICIPATION", revokedAt: null } } },
      ],
      team: {
        status: "APPROVED",
        governorate: sp.governorate || undefined,
        ageGroup: ageGroup || undefined,
      },
    },
    select: {
      id: true,
      fullName: true,
      birthYear: true,
      position: true,
      team: { select: { name: true, governorate: true, neighborhood: true } },
      evaluations: { select: { technical: true, physical: true, tactical: true, discipline: true, matchId: true } },
      events: { where: { type: "GOAL" }, select: { id: true } },
    },
    take: 200,
  });

  const rows = players
    .map((p) => ({
      ...p,
      rating: summarizeRatings(p.evaluations),
      matches: new Set(p.evaluations.map((e) => e.matchId)).size,
      goals: p.events.length,
    }))
    .filter((p) => (p.rating.overall ?? 0) >= minRating)
    .sort((a, b) => (b.rating.overall ?? 0) - (a.rating.overall ?? 0));

  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black">بحث الكشّافين</h1>

      <form className="card grid gap-3 md:grid-cols-5 md:items-end">
        <Select name="governorate" label="المحافظة" value={sp.governorate} options={JAZAN_GOVERNORATES.map((g) => [g, g])} />
        <Select name="ageGroup" label="الفئة العمرية" value={sp.ageGroup} options={Object.entries(AGE_GROUPS).map(([k, g]) => [k, g.label])} />
        <Select name="position" label="المركز" value={sp.position} options={Object.entries(POSITIONS)} />
        <label>
          <span className="label">أقل تقييم</span>
          <input name="minRating" type="number" min={0} max={10} step={0.5} defaultValue={sp.minRating} className="input" />
        </label>
        <button className="btn">بحث</button>
      </form>

      <p className="text-muted">النتائج: {rows.length} لاعب</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((p) => (
          <li key={p.id} className="card space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-xl font-bold">{p.fullName}</p>
                <p className="text-sm text-muted">
                  مواليد {p.birthYear} · {POSITIONS[p.position]} · {p.team.name} ({p.team.neighborhood}، {p.team.governorate})
                </p>
              </div>
              <p className="rounded-full bg-ink px-3 py-1 font-display font-black text-gold">
                {p.rating.overall ?? "—"}
                <span className="text-xs text-muted-dark">/10</span>
              </p>
            </div>
            <p className="text-sm">مباريات مقيّمة: {p.matches} · أهداف: {p.goals}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <label>
      <span className="label">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="input">
        <option value="">الكل</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
