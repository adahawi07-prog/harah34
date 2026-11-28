import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { confirmPayment } from "@/lib/payment-service";

/**
 * إشعار بوابة الدفع (Moyasar webhook). نتحقق من الرمز السري المضبوط في لوحة Moyasar،
 * ثم لا نثق بمحتوى الإشعار: نجلب حالة الفاتورة من البوابة نفسها عبر confirmPayment.
 */
export async function POST(req: Request) {
  const secret = process.env.MOYASAR_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ errors: ["غير مفعّل"] }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { secret_token?: string; data?: { invoice_id?: string; id?: string; metadata?: { payment_id?: string } } } | null;
  const token = Buffer.from(body?.secret_token ?? "");
  const expected = Buffer.from(secret);
  if (token.length !== expected.length || !timingSafeEqual(token, expected)) {
    return NextResponse.json({ errors: ["غير مصرح"] }, { status: 401 });
  }
  const ref = body?.data?.invoice_id ?? body?.data?.id;
  const payment = ref
    ? await db.payment.findUnique({ where: { providerRef: ref } })
    : body?.data?.metadata?.payment_id
      ? await db.payment.findUnique({ where: { id: body.data.metadata.payment_id } })
      : null;
  if (!payment) return NextResponse.json({ ok: true }); // لا نكشف وجود الدفعات
  const result = await confirmPayment(payment.id);
  return NextResponse.json({ ok: true, result });
}
