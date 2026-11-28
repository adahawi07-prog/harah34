import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { formatSar, plans, subscriptionsEnabled, type PlanKey } from "@/lib/subscription";
import ActionForm from "@/components/ActionForm";
import { subscribe } from "../actions";
import ScoutTabs from "../ScoutTabs";
import { scoutStatus } from "../gate";

export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", dateStyle: "long" });
const STATUS = { INITIATED: "لم تكتمل", PAID: "مدفوعة", FAILED: "فشلت" } as const;

export default async function SubscribePage() {
  const user = await requirePageRole("/scouts/subscribe", "SCOUT");
  const status = await scoutStatus(user);
  const payments = await db.payment.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 10 });
  const p = plans();

  return (
    <div className="space-y-6">
      <ScoutTabs />
      <h1 className="text-4xl font-black">اشتراك الكشّافين</h1>
      {!subscriptionsEnabled() && <p className="card">الاشتراكات معطّلة حاليًا، والبحث متاح مجانًا للكشّافين المعتمدين.</p>}
      {!status.verified && (
        <p className="card">يجب اعتماد حسابك ككشّاف أولًا. <Link href="/apply" className="text-pitch-text underline">قدّم طلب الاعتماد</Link></p>
      )}
      {status.subscribedTo && status.subscribedTo > new Date() && (
        <p className="card !border-pitch">اشتراكك ساري حتى <b>{dateFmt.format(status.subscribedTo)}</b>. التجديد يُضاف إلى نهاية اشتراكك الحالي.</p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {(Object.entries(p) as [PlanKey, (typeof p)[PlanKey]][]).map(([key, plan]) => (
          <section key={key} className={`card space-y-3 ${key === "yearly" ? "!border-gold" : ""}`}>
            <h2 className="text-2xl font-black">{plan.label}</h2>
            <p className="font-display text-4xl font-black">{formatSar(plan.amount)}</p>
            <p className="text-sm text-muted">{plan.days} يومًا من البحث في ملفات اللاعبين الموثّقة، والقوائم المختصرة، وطلبات التواصل عبر أولياء الأمور.</p>
            <ActionForm action={subscribe.bind(null, key)} className="flex flex-wrap items-center gap-2">
              <button className="btn" disabled={!status.verified}>اشترك</button>
            </ActionForm>
          </section>
        ))}
      </div>
      <p className="text-sm text-muted">الدفع يتم في صفحة بوابة الدفع (مدى، فيزا، ماستركارد، Apple Pay). لا نحفظ أي بيانات بطاقة.</p>
      {payments.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-black">مدفوعاتك</h2>
          <ul className="card divide-y divide-line !p-0 text-sm">
            {payments.map((x) => (
              <li key={x.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                <span>{p[x.plan as PlanKey]?.label ?? x.plan} · {formatSar(x.amount)}</span>
                <span className="text-muted">{STATUS[x.status]} · {dateFmt.format(x.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
