import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { DevProvider } from "@/lib/payments";
import { formatSar } from "@/lib/subscription";
import { safeNextPath } from "@/lib/access";

export const dynamic = "force-dynamic";

/** صفحة دفع تجريبية للتطوير فقط (PAYMENT_PROVIDER=dev). غير موجودة في الإنتاج. */
export default async function DevCheckout({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ return?: string }> }) {
  if (process.env.NODE_ENV === "production" || (process.env.PAYMENT_PROVIDER ?? "dev") !== "dev") notFound();
  const { id } = await params;
  const user = await requirePageRole(`/dev/checkout/${id}`);
  const payment = await db.payment.findFirst({ where: { id, userId: user.id } });
  if (!payment?.providerRef) notFound();
  const back = (await searchParams).return ?? "/scouts/subscribe";

  async function settle(paid: boolean) {
    "use server";
    DevProvider.settle(payment!.providerRef!, paid);
    const u = new URL(back, "http://x");
    redirect(safeNextPath(u.pathname + u.search));
  }

  return (
    <div className="card mx-auto max-w-md space-y-4 text-center">
      <p className="rounded-full bg-gold/20 px-3 py-1 text-sm font-bold">بوابة دفع تجريبية — للتطوير فقط</p>
      <h1 className="text-3xl font-black">{formatSar(payment.amount)}</h1>
      <div className="flex gap-3">
        <form action={settle.bind(null, true)} className="flex-1"><button className="btn w-full">دفع ناجح</button></form>
        <form action={settle.bind(null, false)} className="flex-1"><button className="btn w-full !bg-transparent !text-red-800 ring-1 ring-red-300">فشل الدفع</button></form>
      </div>
    </div>
  );
}
