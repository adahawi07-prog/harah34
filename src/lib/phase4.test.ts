import { describe, it, expect, vi } from "vitest";
import { extendSubscription, plans, subscriptionActive, subscriptionsEnabled, isPlan } from "./subscription.ts";
import { canSendContact, validateContactMessage } from "./contact.ts";
import { groupComplete, nextGroupName, NEXT_STAGE, QUALIFY_COUNT, qualifiers } from "./stages.ts";
import { computeStandings } from "./standings.ts";
import { MoyasarProvider, DevProvider } from "./payments/index.ts";

const now = new Date("2027-05-01T00:00:00Z");
const day = 86_400_000;

describe("الاشتراكات", () => {
  it("الأسعار من المتغيرات بالهللة", () => {
    expect(plans({}).monthly.amount).toBe(49900);
    expect(plans({ SCOUT_PRICE_MONTHLY: "299.5" }).monthly.amount).toBe(29950);
    expect(plans({ SCOUT_PRICE_YEARLY: "-1" }).yearly.amount).toBe(499000);
    expect(isPlan("yearly")).toBe(true);
    expect(isPlan("forever")).toBe(false);
  });
  it("التجديد المبكر لا يضيع الأيام الباقية", () => {
    expect(extendSubscription(null, 30, now).getTime()).toBe(now.getTime() + 30 * day);
    const later = new Date(now.getTime() + 10 * day);
    expect(extendSubscription(later, 30, now).getTime()).toBe(later.getTime() + 30 * day);
    expect(extendSubscription(new Date(now.getTime() - day), 30, now).getTime()).toBe(now.getTime() + 30 * day);
  });
  it("الحالة، ويمكن تعطيل الاشتراكات للدوري التجريبي", () => {
    expect(subscriptionActive(new Date(now.getTime() + day), now, {})).toBe(true);
    expect(subscriptionActive(new Date(now.getTime() - day), now, {})).toBe(false);
    expect(subscriptionActive(null, now, {})).toBe(false);
    expect(subscriptionActive(null, now, { SCOUT_SUBSCRIPTIONS: "off" })).toBe(true);
    expect(subscriptionsEnabled({})).toBe(true);
  });
});

describe("طلبات التواصل", () => {
  it("يرفض الرسائل القصيرة والروابط والأرقام والبريد", () => {
    expect(validateContactMessage("مرحبا")).toHaveProperty("error");
    expect(validateContactMessage("أنا كشّاف من نادي ضمك وأتابع ابنكم، تواصل معي على 0551234567")).toMatchObject({ error: expect.stringMatching("أرقام") });
    expect(validateContactMessage("أنا كشّاف من نادي ضمك، الرقم ٠٥٥ ١٢٣ ٤٥٦٧ للتواصل معي")).toHaveProperty("error");
    expect(validateContactMessage("أنا كشّاف من نادي ضمك، تفاصيل أكثر على damak.sa للتعرف علينا")).toMatchObject({ error: expect.stringMatching("روابط") });
    expect(validateContactMessage("أنا كشّاف من نادي ضمك، راسلني scout@damak.com لو سمحت")).toHaveProperty("error");
    const ok = validateContactMessage("  أنا كشّاف من أكاديمية نادي ضمك، شدّني أداء ابنكم في الجولة الثالثة   ونود دعوته لتجربة أداء  ");
    expect(ok).toEqual({ message: "أنا كشّاف من أكاديمية نادي ضمك، شدّني أداء ابنكم في الجولة الثالثة ونود دعوته لتجربة أداء" });
  });
  it("طلب واحد معلّق لكل لاعب، وحد يومي", () => {
    expect(canSendContact({ hasPending: false, sentToday: 0 })).toBeNull();
    expect(canSendContact({ hasPending: true, sentToday: 0 })).toMatch("بانتظار");
    expect(canSendContact({ hasPending: false, sentToday: 20 })).toMatch("للحد اليومي");
  });
});

describe("المراحل والتأهل", () => {
  it("تسلسل المراحل وعدد المتأهلين", () => {
    expect(NEXT_STAGE.NEIGHBORHOOD).toBe("GOVERNORATE");
    expect(NEXT_STAGE.NATIONAL).toBeUndefined();
    expect(QUALIFY_COUNT.NEIGHBORHOOD).toBe(4);
  });
  it("المجموعة مكتملة فقط إذا لم تبق مباراة", () => {
    expect(groupComplete([{ status: "FINISHED" }, { status: "CANCELLED" }])).toBe(true);
    expect(groupComplete([{ status: "FINISHED" }, { status: "LIVE" }])).toBe(false);
    expect(groupComplete([])).toBe(false);
  });
  it("المتأهلون حسب الترتيب، والمجموعة التالية حسب المرحلة", () => {
    const rows = computeStandings(
      [{ id: "a", name: "أ" }, { id: "b", name: "ب" }, { id: "c", name: "ج" }],
      [{ homeTeamId: "a", awayTeamId: "b", homeScore: 0, awayScore: 1 }, { homeTeamId: "c", awayTeamId: "a", homeScore: 2, awayScore: 0 }, { homeTeamId: "b", awayTeamId: "c", homeScore: 3, awayScore: 0 }],
    );
    expect(qualifiers(rows, 1)).toEqual(["b"]);
    expect(qualifiers(rows, 4)).toEqual(["b", "c", "a"]);
    const from = { governorate: "صبيا", region: "جازان" };
    expect(nextGroupName("GOVERNORATE", from)).toBe("صبيا");
    expect(nextGroupName("REGION", from)).toBe("جازان");
    expect(nextGroupName("NATIONAL", from)).toBe("النهائيات الوطنية");
  });
});

describe("بوابة الدفع", () => {
  it("Moyasar: فاتورة بالهللة والتحقق من الحالة", async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "inv_1", url: "https://checkout.moyasar.com/inv_1" }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "paid", amount: 49900, currency: "SAR" }), { status: 200 }));
    const m = new MoyasarProvider("sk_test_x", f);
    const c = await m.createCheckout({ paymentId: "p1", amount: 49900, description: "x", returnUrl: "https://a/r", webhookUrl: "https://a/w" });
    expect(c).toEqual({ ref: "inv_1", url: "https://checkout.moyasar.com/inv_1" });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.moyasar.com/v1/invoices");
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("sk_test_x:").toString("base64")}`);
    expect(JSON.parse(init.body)).toMatchObject({ amount: 49900, currency: "SAR", metadata: { payment_id: "p1" } });
    expect(await m.fetchStatus("inv_1")).toEqual({ status: "paid", amount: 49900, currency: "SAR" });
  });
  it("Moyasar: الحالات غير المدفوعة", async () => {
    const st = async (status: string) => {
      const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status, amount: 1, currency: "SAR" })));
      return (await new MoyasarProvider("k", f).fetchStatus("i")).status;
    };
    expect(await st("initiated")).toBe("pending");
    expect(await st("expired")).toBe("failed");
    expect(await st("canceled")).toBe("failed");
  });
  it("بوابة التطوير", async () => {
    const d = new DevProvider();
    const { ref } = await d.createCheckout({ paymentId: "p9", amount: 100, description: "", returnUrl: "/r", webhookUrl: "/w" });
    expect((await d.fetchStatus(ref)).status).toBe("pending");
    DevProvider.settle(ref, true);
    expect(await d.fetchStatus(ref)).toEqual({ status: "paid", amount: 100, currency: "SAR" });
  });
});

import { countBy, percent, suppressedAverage } from "./stats.ts";
describe("أرقام الجهات الرسمية", () => {
  it("يخفي متوسط المجموعات الصغيرة", () => {
    expect(suppressedAverage([7, 8, 9, 6])).toBeNull();
    expect(suppressedAverage([7, 8, 9, 6, 5])).toBe(7);
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
    expect(countBy(["صبيا", "جازان", "صبيا"], (x) => x)).toEqual([{ key: "صبيا", count: 2 }, { key: "جازان", count: 1 }]);
  });
});

import { checkProductionEnv } from "./env-check.ts";
describe("فحص إعدادات الإنتاج", () => {
  const good = {
    DATABASE_URL: "postgres://x", DIRECT_URL: "postgres://y", AUTH_SECRET: "a".repeat(48), APP_URL: "https://harah34.sa",
    SMS_PROVIDER: "taqnyat", SMS_SENDER_ID: "Harah34", TAQNYAT_BEARER_TOKEN: "t",
    STORAGE_PROVIDER: "s3", S3_BUCKET: "b", S3_ACCESS_KEY_ID: "k", S3_SECRET_ACCESS_KEY: "s", SCOUT_SUBSCRIPTIONS: "off",
  };
  it("الإعدادات الكاملة سليمة", () => {
    expect(checkProductionEnv(good)).toEqual({ errors: [], warnings: [] });
  });
  it("يمنع التشغيل بلا رسائل حقيقية أو بسرّ التطوير أو برابط غير آمن", () => {
    const r = checkProductionEnv({ ...good, SMS_PROVIDER: "console", AUTH_SECRET: "dev-only-secret-change-me-0123456789abcdef", APP_URL: "http://x" });
    expect(r.errors.join()).toMatch("SMS_PROVIDER");
    expect(r.errors.join()).toMatch("سرّ التطوير");
    expect(r.errors.join()).toMatch("https");
  });
  it("ينبّه على التخزين والدفع", () => {
    const r = checkProductionEnv({ ...good, STORAGE_PROVIDER: undefined, SCOUT_SUBSCRIPTIONS: undefined });
    expect(r.errors).toEqual([]);
    expect(r.warnings.length).toBe(2);
  });
});

describe("وضع المعاينة", () => {
  it("يسمح بالرسائل في السجل مع تنبيه فقط إذا فُعّل صراحة", () => {
    const base = { DATABASE_URL: "x", DIRECT_URL: "y", AUTH_SECRET: "a".repeat(48), APP_URL: "https://h.app", SMS_PROVIDER: "console", STORAGE_PROVIDER: "s3", S3_BUCKET: "b", S3_ACCESS_KEY_ID: "k", S3_SECRET_ACCESS_KEY: "s", SCOUT_SUBSCRIPTIONS: "off" };
    expect(checkProductionEnv(base).errors.length).toBe(1);
    const r = checkProductionEnv({ ...base, SMS_PREVIEW_MODE: "1" });
    expect(r.errors).toEqual([]);
    expect(r.warnings.join()).toMatch("وضع المعاينة");
  });
});
