// الإشعارات داخل التطبيق، والرسالة النصية للمهم منها
import { db } from "./db.ts";
import { getSmsProvider } from "./sms/index.ts";
import { maskPhone } from "./phone.ts";

export type NotificationInput = { title: string; body: string; link?: string };

/** إشعار داخل التطبيق، ومعه رسالة نصية إذا طُلب. فشل الرسالة لا يوقف العملية. */
export async function notify(userId: string, n: NotificationInput, opts: { sms?: string } = {}) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { phone: true } });
  if (!user) return;
  await db.notification.create({ data: { userId, title: n.title, body: n.body, link: n.link ?? null } });
  if (opts.sms) await sendSms(user.phone, opts.sms);
}

/** رسالة نصية لرقم قد لا يكون له حساب (مثل ولي أمر لم يسجّل دخوله بعد) */
export async function sendSms(phone: string, text: string) {
  try {
    await getSmsProvider().send(phone, text);
  } catch (err) {
    console.error(`[notify] فشل إرسال رسالة إلى ${maskPhone(phone)}:`, (err as Error).message);
  }
}

export async function unreadCount(userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}
