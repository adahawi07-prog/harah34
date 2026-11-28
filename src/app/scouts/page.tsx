import Link from "next/link";
import { db } from "@/lib/db";
import { AGE_GROUPS, JAZAN_GOVERNORATES, POSITIONS, type AgeGroupKey, type PositionKey } from "@/lib/constants";
import { summarizeRatings } from "@/lib/rating";
import { requirePageRole } from "@/lib/auth";
import ScoutTabs from "./ScoutTabs";
import { scoutStatus } from "./gate";

export const dynamic = "force-dynamic";

/**
 * بحث الكشّافين: يظهر فقط اللاعبون الذين وافق أولياء أمورهم على الظهور للكشّافين (SCOUT_VISIBLE).
 * لا يُعرض أي رقم جوال. التواصل يكون عبر طلب يصل لولي الأمر (المرحلة 4).
 */
export default async function ScoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ governorate?: string; ageGroup?: string; position?: string; minRating?: string; verified?: string }>;
}) {
  const user = await requirePageRole("/scouts", "SCOUT");
  const status = await scoutStatus(user);
  if (!status.verified) {
    return (
      <div className="card space-y-3">
        <h1 className="text-3xl font-black">حسابك بانتظار الاعتماد</h1>
        <p className="text-muted">لا تظهر ملفات اللاعبين إلا للكشّافين الذين اعتمدتهم الإدارة.</p>
        <Link href="/apply" className="btn">طلب الاعتماد</Link>
      </div>
    );
  }
  if (!status.active) {
    return (
      <div className="space-y-6">
        <ScoutTabs />
        <div className="card space-y-3">
          <h1 className="text-3xl font-black">{status.subscribedTo ? "انتهى اشتراكك" : "اشترك لتبدأ البحث"}</h1>
          <p className="text-muted">البحث في ملفات اللاعبين الموثّقة وطلبات التواصل متاحة للكشّافين المشتركين.</p>
          <Link href="/scouts/subscribe" className="btn">خطط الاشتراك</Link>
        </div>
      </div>
    );
  }
  const sp = await searchParams;
  const ageGroup = sp.ageGroup as AgeGroupKey | undefined;
  const position = sp.position as PositionKey | undefined;
  const minRating = Number(sp.minRating ?? 0);

  const players = await db.player.findMany({
    where: {
      position: position || undefined,
      idVerified: sp.verified === "1" ? true : undefined,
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
      idVerified: true,
      _count: { select: { media: { where: { status: "READY" } } } },
      consents: { where: { scope: "MEDIA", revokedAt: null }, select: { id: true } },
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
      hasMedia: p.consents.length > 0,
    }))
    .filter((p) => (p.rating.overall ?? 0) >= minRating)
    .sort((a, b) => (b.rating.overall ?? 0) - (a.rating.overall ?? 0));

  return (
    <div className="space-y-6">
      <ScoutTabs />
      <h1 className="text-4xl font-black">بحث الكشّافين</h1>

      <form className="card grid gap-3 md:grid-cols-6 md:items-end">
        <Select name="governorate" label="المحافظة" value={sp.governorate} options={JAZAN_GOVERNORATES.map((g) => [g, g])} />
        <Select name="ageGroup" label="الفئة العمرية" value={sp.ageGroup} options={Object.entries(AGE_GROUPS).map(([k, g]) => [k, g.label])} />
        <Select name="position" label="المركز" value={sp.position} options={Object.entries(POSITIONS)} />
        <label>
          <span className="label">أقل تقييم</span>
          <input name="minRating" type="number" min={0} max={10} step={0.5} defaultValue={sp.minRating} className="input" />
        </label>
        <label className="flex items-center gap-2 md:pb-3">
          <input type="checkbox" name="verified" value="1" defaultChecked={sp.verified === "1"} className="size-4" />
          <span className="font-bold">العمر موثّق فقط</span>
        </label>
        <button className="btn">بحث</button>
      </form>

      <p className="text-muted">النتائج: {rows.length} لاعب</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((p) => (
          <li key={p.id} className="card space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link href={`/players/${p.id}`} className="font-display text-xl font-bold underline decoration-line underline-offset-4">{p.fullName}</Link>
                {p.idVerified && <span className="mr-2 rounded-full bg-pitch/15 px-2 py-0.5 text-xs font-bold text-pitch-text">✓ العمر موثّق</span>}
                <p className="text-sm text-muted">
                  مواليد {p.birthYear} · {POSITIONS[p.position]} · {p.team.name} ({p.team.neighborhood}، {p.team.governorate})
                </p>
              </div>
              <p className="rounded-full bg-ink px-3 py-1 font-display font-black text-gold">
                {p.rating.overall ?? "—"}
                <span className="text-xs text-muted-dark">/10</span>
              </p>
            </div>
            <p className="text-sm">مباريات مقيّمة: {p.matches} · أهداف: {p.goals}{p.hasMedia && p._count.media > 0 && ` · ${p._count.media} صور ومقاطع`}</p>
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
