import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { applyAsCoach, applyAsScout } from "./actions";

export const dynamic = "force-dynamic";

export default async function ApplyPage() {
  const user = await requirePageRole("/apply");
  const [coach, scout] = await Promise.all([
    db.coachProfile.findUnique({ where: { userId: user.id } }),
    db.scoutProfile.findUnique({ where: { userId: user.id } }),
  ]);
  const status = (p: { verified: boolean; rejectedAt: Date | null } | null) =>
    !p ? null : p.verified ? "معتمد" : p.rejectedAt ? "رُفض طلبك، يمكنك تعديله وإعادة إرساله" : "طلبك قيد المراجعة";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-black">طلب اعتماد</h1>
        <p className="text-muted">للمدربين المعتمدين من الاتحاد السعودي لكرة القدم، ولكشّافي الأندية والأكاديميات.</p>
      </div>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-black">مدرب</h2>
          {status(coach) && <span className="rounded-full bg-paper px-3 py-1 text-sm font-bold">{status(coach)}</span>}
        </div>
        {!coach?.verified && (
          <ActionForm action={applyAsCoach} className="grid gap-3 md:grid-cols-2">
            <label>
              <span className="label">الاسم الكامل</span>
              <input name="name" className="input" defaultValue={user.name} required />
            </label>
            <label>
              <span className="label">مستوى الرخصة</span>
              <select name="licenseLevel" className="input" defaultValue={coach?.licenseLevel ?? "C"}>
                {["C", "B", "A", "PRO"].map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
            <label>
              <span className="label">رقم الرخصة</span>
              <input name="licenseNumber" className="input" dir="ltr" defaultValue={coach?.licenseNumber ?? ""} required />
            </label>
            <label>
              <span className="label">صورة الرخصة أو ملف PDF {coach?.licenseFile && "(مرفوعة، ارفع غيرها للاستبدال)"}</span>
              <input name="license" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="input" required={!coach?.licenseFile} />
            </label>
            <p className="text-sm text-muted md:col-span-2">لا يرى الرخصة إلا الإدارة. الحد الأقصى 5 ميقابايت.</p>
            <button className="btn md:justify-self-start">إرسال الطلب</button>
          </ActionForm>
        )}
      </section>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-black">كشّاف</h2>
          {status(scout) && <span className="rounded-full bg-paper px-3 py-1 text-sm font-bold">{status(scout)}</span>}
        </div>
        {!scout?.verified && (
          <ActionForm action={applyAsScout} className="grid gap-3 md:grid-cols-2">
            <label>
              <span className="label">الاسم الكامل</span>
              <input name="name" className="input" defaultValue={user.name} required />
            </label>
            <label>
              <span className="label">النادي أو الأكاديمية</span>
              <input name="organization" className="input" defaultValue={scout?.organization ?? ""} required />
            </label>
            <button className="btn md:justify-self-start">إرسال الطلب</button>
          </ActionForm>
        )}
      </section>
    </div>
  );
}
