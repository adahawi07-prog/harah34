// طلبات تواصل الكشّافين (منطق خالص)

export const CONTACT_LIMITS = { perDay: 20, minLength: 20, maxLength: 500 };

/**
 * رسالة الكشّاف تصل لولي أمر قاصر: نمنع الروابط وأرقام الجوال والبريد فيها،
 * فالتواصل يتم فقط إذا وافق ولي الأمر وبمبادرته هو.
 */
export function validateContactMessage(raw: string): { message: string } | { error: string } {
  const message = raw.replace(/\s+/g, " ").trim();
  if (message.length < CONTACT_LIMITS.minLength) return { error: `اكتب رسالة واضحة (${CONTACT_LIMITS.minLength} حرفًا على الأقل): من أنت، ولماذا تريد التواصل` };
  if (message.length > CONTACT_LIMITS.maxLength) return { error: `الرسالة أطول من ${CONTACT_LIMITS.maxLength} حرف` };
  const latin = message.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|sa|io|me|ly)\b/i.test(latin)) return { error: "لا تضع روابط في الرسالة" };
  if (/[\w.+-]+@[\w-]+\.\w+/.test(latin)) return { error: "لا تضع بريدًا إلكترونيًا في الرسالة" };
  if (/(\d[\s-]?){8,}/.test(latin)) return { error: "لا تضع أرقام تواصل في الرسالة. إذا وافق ولي الأمر نرسل له رقمك" };
  return { message };
}

export function canSendContact(opts: { hasPending: boolean; sentToday: number }): string | null {
  if (opts.hasPending) return "لديك طلب سابق لهذا اللاعب بانتظار رد ولي الأمر";
  if (opts.sentToday >= CONTACT_LIMITS.perDay) return "وصلت للحد اليومي من طلبات التواصل";
  return null;
}
