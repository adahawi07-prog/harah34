import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { confirmPayment } from "@/lib/payment-service";

export const dynamic = "force-dynamic";

/** العودة من صفحة الدفع: نتحقق من المزوّد مباشرة ولا نعتمد على أي شيء في الرابط غير رقم الدفعة */
export default async function PaymentReturn({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const user = await requirePageRole("/scouts/subscribe", "SCOUT");
  const id = (await searchParams).payment ?? "";
  const payment = await db.payment.findFirst({ where: { id, userId: user.id } });
  const result = payment ? await confirmPayment(payment.id) : "not_found";

  const view = {
    paid: { title: "تم تفعيل اشتراكك", text: "شكرًا لك. يمكنك الآن البحث في ملفات اللاعبين.", href: "/scouts", cta: "ابدأ البحث" },
    pending: { title: "الدفع قيد المعالجة", text: "لم يصلنا تأكيد البوابة بعد. حدّث الصفحة بعد دقيقة.", href: `/scouts/subscribe/return?payment=${id}`, cta: "تحديث" },
    failed: { title: "لم يكتمل الدفع", text: "لم يُخصم منك شيء إذا لم تُكمل الدفع. يمكنك المحاولة مرة ثانية.", href: "/scouts/subscribe", cta: "المحاولة مرة ثانية" },
    not_found: { title: "الدفعة غير موجودة", text: "", href: "/scouts/subscribe", cta: "صفحة الاشتراك" },
  }[result];

  return (
    <div className="card mx-auto max-w-md space-y-3 text-center">
      <h1 className={`text-3xl font-black ${result === "paid" ? "text-pitch-text" : ""}`}>{view.title}</h1>
      {view.text && <p className="text-muted">{view.text}</p>}
      <Link href={view.href} className="btn">{view.cta}</Link>
    </div>
  );
}
