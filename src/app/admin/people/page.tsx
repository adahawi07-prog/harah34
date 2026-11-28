import { db } from "@/lib/db";
import { formatSaudiPhone } from "@/lib/phone";
import ActionForm from "@/components/ActionForm";
import { grantScoutSubscription, reviewApplication, upsertUserRole } from "../actions";
import { ROLE_LABELS, dateFmt } from "../labels";

export const dynamic = "force-dynamic";

export default async function AdminPeople() {
  const [coachApps, scoutApps, staff] = await Promise.all([
    db.coachProfile.findMany({
      where: { verified: false, rejectedAt: null },
      orderBy: { appliedAt: "asc" },
      include: { user: { select: { id: true, name: true, phone: true, role: true, _count: { select: { managedTeams: true } } } } },
    }),
    db.scoutProfile.findMany({
      where: { verified: false, rejectedAt: null },
      orderBy: { appliedAt: "asc" },
      include: { user: { select: { id: true, name: true, phone: true, role: true, _count: { select: { managedTeams: true } } } } },
    }),
    db.user.findMany({
      where: { role: { in: ["ADMIN", "COACH", "SCOUT", "OFFICIAL"] } },
      orderBy: [{ role: "asc" }, { name: "asc" }],
      include: { coachProfile: true, scoutProfile: true },
    }),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-black">المدربون والكشّافون</h1>

      <section className="space-y-3">
        <h2 className="text-2xl font-black">طلبات الاعتماد ({coachApps.length + scoutApps.length})</h2>
        {coachApps.length + scoutApps.length === 0 && <p className="card text-muted">لا توجد طلبات جديدة.</p>}
        <ul className="grid gap-3 md:grid-cols-2">
          {coachApps.map((c) => (
            <li key={c.id} className="card space-y-2">
              <p className="text-sm font-bold text-pitch-text">طلب مدرب</p>
              <p className="font-display text-xl font-bold">{c.user.name}</p>
              <p className="text-sm" dir="ltr">{formatSaudiPhone(c.user.phone)}</p>
              <p className="text-sm">رخصة {c.licenseLevel} · رقم {c.licenseNumber} · قدّم في {dateFmt.format(c.appliedAt)}</p>
              {c.licenseFile ? (
                <a href={`/api/admin/files?key=${encodeURIComponent(c.licenseFile)}`} target="_blank" className="inline-block text-pitch-text underline">
                  عرض ملف الرخصة
                </a>
              ) : (
                <p className="text-sm text-red-800">لم يرفع ملف الرخصة</p>
              )}
              <ManagerWarning count={c.user._count.managedTeams} />
              <Review userId={c.user.id} kind="coach" />
            </li>
          ))}
          {scoutApps.map((s) => (
            <li key={s.id} className="card space-y-2">
              <p className="text-sm font-bold text-gold">طلب كشّاف</p>
              <p className="font-display text-xl font-bold">{s.user.name}</p>
              <p className="text-sm" dir="ltr">{formatSaudiPhone(s.user.phone)}</p>
              <p className="text-sm">{s.organization} · قدّم في {dateFmt.format(s.appliedAt)}</p>
              <ManagerWarning count={s.user._count.managedTeams} />
              <Review userId={s.user.id} kind="scout" />
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-black">إضافة شخص أو تغيير دوره</h2>
        <ActionForm action={upsertUserRole} className="card grid gap-3 md:grid-cols-4 md:items-end" resetOnSuccess>
          <label>
            <span className="label">الجوال</span>
            <input name="phone" className="input" dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" required />
          </label>
          <label>
            <span className="label">الاسم</span>
            <input name="name" className="input" required />
          </label>
          <label>
            <span className="label">الدور</span>
            <select name="role" className="input" defaultValue="COACH">
              {(["COACH", "SCOUT", "OFFICIAL", "ADMIN", "TEAM_MANAGER"] as const).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </label>
          <button className="btn">حفظ</button>
        </ActionForm>
        <p className="text-sm text-muted">
          الشخص يدخل بعدها برقمه. منح دور الكشّاف يعتمده مباشرة. المدرب لا يدير المباريات حتى تكون رخصته مرفوعة ومعتمدة.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-black">الطاقم الحالي</h2>
        <ul className="card divide-y divide-line !p-0">
          {staff.map((u) => {
            const pending =
              (u.role === "COACH" && !u.coachProfile?.verified) || (u.role === "SCOUT" && !u.scoutProfile?.verified);
            return (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <b>{u.name || "بدون اسم"}</b> · {ROLE_LABELS[u.role]}
                  {u.coachProfile && ` · رخصة ${u.coachProfile.licenseLevel}`}
                  {u.scoutProfile && u.scoutProfile.organization !== "—" && ` · ${u.scoutProfile.organization}`}
                </span>
                <span className="flex items-center gap-3">
                  {pending && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-xs font-bold">غير معتمد</span>}
                  <span dir="ltr" className="text-muted">{formatSaudiPhone(u.phone)}</span>
                </span>
                {u.role === "SCOUT" && u.scoutProfile?.verified && (
                  <ActionForm action={grantScoutSubscription.bind(null, u.id)} className="flex w-full flex-wrap items-center gap-2">
                    <span className="text-muted">
                      {u.scoutProfile.subscribedTo && u.scoutProfile.subscribedTo > new Date() ? `مشترك حتى ${dateFmt.format(u.scoutProfile.subscribedTo)}` : "بلا اشتراك"}
                    </span>
                    <input type="date" name="until" className="input !w-auto !py-1" required />
                    <button className="rounded-full px-3 py-1 ring-1 ring-line">منح اشتراك حتى</button>
                  </ActionForm>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Review({ userId, kind }: { userId: string; kind: "coach" | "scout" }) {
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      <ActionForm action={reviewApplication.bind(null, userId, kind, true)} className="flex flex-wrap items-center gap-2">
        <button className="btn !px-4 !py-2 text-sm">اعتماد</button>
      </ActionForm>
      <ActionForm action={reviewApplication.bind(null, userId, kind, false)} confirm="ترفض هذا الطلب؟" className="flex flex-wrap items-center gap-2">
        <button className="btn !bg-transparent !px-4 !py-2 text-sm !text-red-800 ring-1 ring-red-300">رفض</button>
      </ActionForm>
    </div>
  );
}

function ManagerWarning({ count }: { count: number }) {
  if (!count) return null;
  return <p className="text-sm text-red-800">يدير {count} فريق. اعتماده يغيّر دوره، فلن يستطيع تسجيل فرق جديدة.</p>;
}
