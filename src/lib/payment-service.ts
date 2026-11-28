// بدء دفع الاشتراك وتأكيده. التأكيد يعتمد على حالة الفاتورة من المزوّد، لا على ما يرسله المتصفح.
import type { User } from "@prisma/client";
import { db } from "./db.ts";
import { audit } from "./audit.ts";
import { appUrl } from "./consent-service.ts";
import { getPaymentProvider } from "./payments/index.ts";
import { extendSubscription, plans, type PlanKey } from "./subscription.ts";
import { notify } from "./notify.ts";

export async function startCheckout(user: User, plan: PlanKey): Promise<{ url: string } | { error: string }> {
  const profile = await db.scoutProfile.findUnique({ where: { userId: user.id } });
  if (!profile?.verified) return { error: "يجب اعتماد حسابك ككشّاف قبل الاشتراك" };
  const p = plans()[plan];
  const provider = getPaymentProvider();
  const payment = await db.payment.create({ data: { userId: user.id, provider: provider.name, plan, amount: p.amount } });
  try {
    const checkout = await provider.createCheckout({
      paymentId: payment.id,
      amount: p.amount,
      description: `اشتراك كشّاف ${p.label} — حارة 34`,
      returnUrl: `${appUrl()}/scouts/subscribe/return?payment=${payment.id}`,
      webhookUrl: `${appUrl()}/api/payments/webhook`,
    });
    await db.payment.update({ where: { id: payment.id }, data: { providerRef: checkout.ref } });
    return { url: checkout.url };
  } catch (err) {
    console.error("[payment]", (err as Error).message);
    await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    return { error: "تعذّر فتح صفحة الدفع، حاول بعد قليل" };
  }
}

export type ConfirmResult = "paid" | "failed" | "pending" | "not_found";

/** يجلب الحالة من المزوّد ويطبّق الاشتراك مرة واحدة فقط (آمن للاستدعاء المتكرر من الصفحة والـwebhook) */
export async function confirmPayment(paymentId: string): Promise<ConfirmResult> {
  const payment = await db.payment.findUnique({ where: { id: paymentId } });
  if (!payment?.providerRef) return "not_found";
  if (payment.status === "PAID") return "paid";
  if (payment.status === "FAILED") return "failed";

  const remote = await getPaymentProvider().fetchStatus(payment.providerRef);
  if (remote.status === "pending") return "pending";
  if (remote.status === "failed" || remote.amount !== payment.amount || remote.currency !== payment.currency) {
    await db.payment.updateMany({ where: { id: paymentId, status: "INITIATED" }, data: { status: "FAILED" } });
    return "failed";
  }

  const days = plans()[payment.plan as PlanKey]?.days ?? 30;
  const applied = await db.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({ where: { id: paymentId, status: "INITIATED" }, data: { status: "PAID", paidAt: new Date() } });
    if (claimed.count === 0) return false;
    const profile = await tx.scoutProfile.findUnique({ where: { userId: payment.userId } });
    const periodEnd = extendSubscription(profile?.subscribedTo ?? null, days);
    await tx.scoutProfile.update({ where: { userId: payment.userId }, data: { subscribedTo: periodEnd } });
    await tx.payment.update({ where: { id: paymentId }, data: { periodEnd } });
    await audit(tx, payment.userId, "payment.paid", "Payment", paymentId, { plan: payment.plan, amount: payment.amount, periodEnd: periodEnd.toISOString() });
    return true;
  });
  if (applied) {
    await notify(payment.userId, { title: "تم تفعيل اشتراكك", body: "يمكنك الآن البحث في ملفات اللاعبين وإرسال طلبات التواصل.", link: "/scouts" });
  }
  return "paid";
}

/** الإدارة تمنح اشتراكًا يدويًا (مثل أندية الدوري التجريبي) */
export async function grantSubscription(adminId: string, scoutUserId: string, until: Date) {
  await db.$transaction([
    db.scoutProfile.update({ where: { userId: scoutUserId }, data: { subscribedTo: until } }),
    audit(db, adminId, "subscription.grant", "User", scoutUserId, { until: until.toISOString() }),
  ]);
}
