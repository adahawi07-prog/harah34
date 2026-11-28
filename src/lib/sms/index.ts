// إرسال الرسائل النصية. المزوّد يُختار من SMS_PROVIDER: console (التطوير) | unifonic | taqnyat
import { maskPhone } from "../phone.ts";

export interface SmsProvider {
  readonly name: string;
  /** @param to بصيغة +9665XXXXXXXX */
  send(to: string, body: string): Promise<void>;
}

export class SmsError extends Error {}

/** المزوّدون السعوديون يطلبون الرقم بدون + : 9665XXXXXXXX */
export function toProviderRecipient(e164: string): string {
  return e164.replace(/^\+/, "");
}

type Fetch = typeof fetch;

/** للتطوير فقط: يطبع الرسالة في الطرفية مع إخفاء الرقم */
export class ConsoleSms implements SmsProvider {
  readonly name = "console";
  readonly sent: { to: string; body: string }[] = [];
  async send(to: string, body: string) {
    this.sent.push({ to, body });
    // نخفي أي رقم جوال داخل نص الرسالة أيضًا (مثل رقم الكشّاف المرسل لولي الأمر)
    const safe = body.replace(/(?:\+?966|0)?5\d{8}/g, (m) => maskPhone(m.startsWith("+") ? m : `+966${m.slice(-9)}`));
    console.info(`[sms:console] إلى ${maskPhone(to)}: ${safe}`);
  }
}

/** Unifonic — https://docs.unifonic.com (REST SMS API) */
export class UnifonicSms implements SmsProvider {
  readonly name = "unifonic";
  constructor(
    private appSid: string,
    private senderId: string,
    private fetchImpl: Fetch = fetch,
    private baseUrl = "https://el.cloud.unifonic.com",
  ) {}
  async send(to: string, body: string) {
    const form = new URLSearchParams({
      AppSid: this.appSid,
      SenderID: this.senderId,
      Recipient: toProviderRecipient(to),
      Body: body,
      responseType: "JSON",
    });
    const res = await this.fetchImpl(`${this.baseUrl}/rest/SMS/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const data = (await res.json().catch(() => null)) as { success?: boolean | string; errorCode?: string } | null;
    if (!res.ok || !(data?.success === true || data?.success === "true")) {
      throw new SmsError(`unifonic: فشل الإرسال (${res.status}${data?.errorCode ? ` ${data.errorCode}` : ""})`);
    }
  }
}

/** Taqnyat — https://dev.taqnyat.sa (Send Message API) */
export class TaqnyatSms implements SmsProvider {
  readonly name = "taqnyat";
  constructor(
    private bearerToken: string,
    private sender: string,
    private fetchImpl: Fetch = fetch,
    private baseUrl = "https://api.taqnyat.sa",
  ) {}
  async send(to: string, body: string) {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.bearerToken}` },
      body: JSON.stringify({ recipients: [toProviderRecipient(to)], body, sender: this.sender }),
    });
    if (!res.ok) throw new SmsError(`taqnyat: فشل الإرسال (${res.status})`);
  }
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`المتغير ${name} مطلوب لمزوّد الرسائل`);
  return v;
}

let cached: SmsProvider | null = null;

export function getSmsProvider(): SmsProvider {
  if (cached) return cached;
  const kind = process.env.SMS_PROVIDER ?? "console";
  if (kind === "unifonic") cached = new UnifonicSms(required("UNIFONIC_APP_SID"), required("SMS_SENDER_ID"));
  else if (kind === "taqnyat") cached = new TaqnyatSms(required("TAQNYAT_BEARER_TOKEN"), required("SMS_SENDER_ID"));
  else if (kind === "console") {
    // وضع المعاينة: قبل اعتماد مزوّد الرسائل، يقرأ صاحب المشروع الرمز من سجل الخادم (Vercel Logs) ليجرّب بنفسه
    if (process.env.NODE_ENV === "production" && process.env.SMS_PREVIEW_MODE !== "1") {
      throw new Error("SMS_PROVIDER=console غير مسموح في الإنتاج إلا مع SMS_PREVIEW_MODE=1");
    }
    cached = new ConsoleSms();
  } else throw new Error(`مزوّد رسائل غير معروف: ${kind}`);
  return cached;
}

/** للاختبارات */
export function setSmsProvider(p: SmsProvider | null) {
  cached = p;
}
