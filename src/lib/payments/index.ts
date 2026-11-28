// بوابات الدفع. PAYMENT_PROVIDER: dev (التطوير: صفحة دفع تجريبية) | moyasar
// لا نستقبل ولا نخزّن أي بيانات بطاقة: الدفع يتم في صفحة المزوّد، ونتحقق من الحالة من المزوّد مباشرة.

export type CheckoutInput = { paymentId: string; amount: number; description: string; returnUrl: string; webhookUrl: string };
export type RemoteStatus = { status: "paid" | "failed" | "pending"; amount: number; currency: string };

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CheckoutInput): Promise<{ ref: string; url: string }>;
  fetchStatus(ref: string): Promise<RemoteStatus>;
}

type Fetch = typeof fetch;

/**
 * Moyasar — فواتير مستضافة (Invoices API): https://docs.moyasar.com
 * نطابق حقول الطلب مع التوثيق قبل التشغيل الفعلي بمفاتيح الاختبار.
 */
export class MoyasarProvider implements PaymentProvider {
  readonly name = "moyasar";
  constructor(private secretKey: string, private fetchImpl: Fetch = fetch, private baseUrl = "https://api.moyasar.com/v1") {}
  private auth() {
    return `Basic ${Buffer.from(`${this.secretKey}:`).toString("base64")}`;
  }
  async createCheckout(i: CheckoutInput) {
    const res = await this.fetchImpl(`${this.baseUrl}/invoices`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: this.auth() },
      body: JSON.stringify({
        amount: i.amount,
        currency: "SAR",
        description: i.description,
        success_url: i.returnUrl,
        back_url: i.returnUrl,
        callback_url: i.webhookUrl,
        metadata: { payment_id: i.paymentId },
      }),
    });
    const data = (await res.json().catch(() => null)) as { id?: string; url?: string; message?: string } | null;
    if (!res.ok || !data?.id || !data.url) throw new Error(`moyasar: تعذّر إنشاء الفاتورة (${res.status})`);
    return { ref: data.id, url: data.url };
  }
  async fetchStatus(ref: string): Promise<RemoteStatus> {
    const res = await this.fetchImpl(`${this.baseUrl}/invoices/${encodeURIComponent(ref)}`, { headers: { Authorization: this.auth() } });
    const data = (await res.json().catch(() => null)) as { status?: string; amount?: number; currency?: string } | null;
    if (!res.ok || !data) throw new Error(`moyasar: تعذّر جلب حالة الفاتورة (${res.status})`);
    const status = data.status === "paid" ? "paid" : data.status === "failed" || data.status === "canceled" || data.status === "expired" ? "failed" : "pending";
    return { status, amount: data.amount ?? 0, currency: data.currency ?? "SAR" };
  }
}

/** للتطوير فقط: صفحة دفع تجريبية داخل التطبيق تحدد النتيجة */
const devResults: Map<string, RemoteStatus> = ((globalThis as { __h34DevPayments?: Map<string, RemoteStatus> }).__h34DevPayments ??= new Map());

export class DevProvider implements PaymentProvider {
  readonly name = "dev";
  async createCheckout(i: CheckoutInput) {
    const ref = `dev_${i.paymentId}`;
    devResults.set(ref, { status: "pending", amount: i.amount, currency: "SAR" });
    return { ref, url: `/dev/checkout/${i.paymentId}?return=${encodeURIComponent(i.returnUrl)}` };
  }
  async fetchStatus(ref: string) {
    return devResults.get(ref) ?? { status: "failed" as const, amount: 0, currency: "SAR" };
  }
  static settle(ref: string, paid: boolean) {
    const r = devResults.get(ref);
    if (r) devResults.set(ref, { ...r, status: paid ? "paid" : "failed" });
  }
}

let cached: PaymentProvider | null = null;
export function getPaymentProvider(): PaymentProvider {
  if (cached) return cached;
  const kind = process.env.PAYMENT_PROVIDER ?? "dev";
  if (kind === "moyasar") {
    const key = process.env.MOYASAR_SECRET_KEY;
    if (!key) throw new Error("MOYASAR_SECRET_KEY مطلوب");
    cached = new MoyasarProvider(key);
  } else if (kind === "dev") {
    if (process.env.NODE_ENV === "production") throw new Error("PAYMENT_PROVIDER=dev غير مسموح في الإنتاج");
    cached = new DevProvider();
  } else throw new Error(`بوابة دفع غير معروفة: ${kind}`);
  return cached;
}
export function setPaymentProvider(p: PaymentProvider | null) {
  cached = p;
}
