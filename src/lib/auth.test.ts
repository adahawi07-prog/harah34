import { describe, it, expect, vi } from "vitest";
import { decideSend, checkChallenge, normalizeOtpInput, OTP_POLICY } from "./otp.ts";
import { generateOtpCode, hmac, randomToken, safeEqualHex, sha256 } from "./secrets.ts";
import { roleAllowed, ruleFor, safeNextPath, shouldBootstrapAdmin } from "./access.ts";
import { consentChanges, consentLinkState } from "./consent.ts";
import { TaqnyatSms, UnifonicSms, toProviderRecipient } from "./sms/index.ts";

const now = new Date("2027-01-01T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("رموز التحقق", () => {
  it("يولّد 6 أرقام ورموزًا عشوائية طويلة", () => {
    for (let i = 0; i < 50; i++) expect(generateOtpCode()).toMatch(/^\d{6}$/);
    expect(randomToken()).not.toBe(randomToken());
    expect(randomToken().length).toBeGreaterThanOrEqual(43);
  });

  it("البصمة ثابتة وتختلف باختلاف السر", () => {
    expect(hmac("123456", "a".repeat(32))).toBe(hmac("123456", "a".repeat(32)));
    expect(hmac("123456", "a".repeat(32))).not.toBe(hmac("123456", "b".repeat(32)));
    expect(safeEqualHex(sha256("x"), sha256("x"))).toBe(true);
    expect(safeEqualHex(sha256("x"), sha256("y"))).toBe(false);
    expect(safeEqualHex(sha256("x"), "ab")).toBe(false);
  });

  it("يقبل الرمز بالأرقام العربية الهندية", () => {
    expect(normalizeOtpInput("١٢٣ ٤٥٦")).toBe("123456");
    expect(normalizeOtpInput("12345")).toBeNull();
    expect(normalizeOtpInput("12345a")).toBeNull();
  });

  it("يفرض دقيقة بين الطلبات وحدًا في الساعة", () => {
    expect(decideSend([], [], now).ok).toBe(true);
    const cooldown = decideSend([ago(20_000)], [], now);
    expect(cooldown.ok).toBe(false);
    if (!cooldown.ok) expect(cooldown.retryAfterSec).toBe(40);

    const five = [1, 2, 3, 4, 5].map((m) => ago(m * 10 * 60_000));
    const hourly = decideSend(five, [], now);
    expect(hourly.ok).toBe(false);
    if (!hourly.ok) expect(hourly.retryAfterSec).toBe(10 * 60);

    // طلبات أقدم من ساعة لا تُحسب
    expect(decideSend([ago(61 * 60_000), ago(62 * 60_000)], [], now).ok).toBe(true);
    const ip = Array.from({ length: OTP_POLICY.maxPerIpPerHour }, (_, i) => ago((i + 2) * 60_000));
    expect(decideSend([], ip, now).ok).toBe(false);
  });

  it("يرفض الرمز المنتهي والمستخدم وبعد استنفاد المحاولات", () => {
    const fresh = { attempts: 0, expiresAt: new Date(now.getTime() + 60_000), consumedAt: null };
    expect(checkChallenge(fresh, now).ok).toBe(true);
    expect(checkChallenge(null, now).ok).toBe(false);
    expect(checkChallenge({ ...fresh, consumedAt: now }, now).ok).toBe(false);
    expect(checkChallenge({ ...fresh, expiresAt: now }, now)).toMatchObject({ ok: false, burn: true });
    expect(checkChallenge({ ...fresh, attempts: OTP_POLICY.maxAttempts }, now)).toMatchObject({ ok: false, burn: true });
  });
});

describe("الصلاحيات", () => {
  it("يطابق المسارات المحمية بدقة", () => {
    expect(ruleFor("/coach")?.roles).toEqual(["COACH"]);
    expect(ruleFor("/coach/matches/abc")?.roles).toEqual(["COACH"]);
    expect(ruleFor("/coaching")).toBeNull();
    expect(ruleFor("/api/seasons/x/schedule")?.roles).toEqual(["ADMIN"]);
    expect(ruleFor("/standings")).toBeNull();
    expect(ruleFor("/api/auth/request-otp")).toBeNull();
    expect(ruleFor("/consent/tok")).toBeNull();
  });

  it("الإدارة تدخل كل شيء والباقي حسب الدور", () => {
    expect(roleAllowed("ADMIN", ["COACH"])).toBe(true);
    expect(roleAllowed("COACH", ["COACH"])).toBe(true);
    expect(roleAllowed("SCOUT", ["COACH"])).toBe(false);
    expect(roleAllowed("GUARDIAN", "any")).toBe(true);
  });

  it("لا يحوّل لموقع خارجي بعد الدخول", () => {
    expect(safeNextPath("/coach?x=1")).toBe("/coach?x=1");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("/\\evil.com")).toBe("/");
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath(undefined)).toBe("/");
  });
});

describe("موافقة ولي الأمر", () => {
  it("يحوّل الرد إلى نطاقات", () => {
    expect(consentChanges({ decision: "accept", media: false, scoutVisible: true })).toEqual({
      grant: ["PARTICIPATION", "SCOUT_VISIBLE"],
      revoke: ["MEDIA"],
    });
    expect(consentChanges({ decision: "decline", media: true, scoutVisible: true }).grant).toEqual([]);
  });

  it("الرابط لمرة واحدة، وله تاريخ انتهاء، ويبطل إذا تغيّر جوال ولي الأمر", () => {
    const req = { expiresAt: new Date(now.getTime() + 1000), respondedAt: null, guardianPhone: "+966512345678" };
    expect(consentLinkState(req, "+966512345678", now)).toBe("valid");
    expect(consentLinkState(req, "+966511111111", now)).toBe("invalid");
    expect(consentLinkState(null, null, now)).toBe("invalid");
    expect(consentLinkState({ ...req, respondedAt: now }, "+966512345678", now)).toBe("answered");
    expect(consentLinkState({ ...req, expiresAt: now }, "+966512345678", now)).toBe("expired");
  });
});

describe("مزوّدو الرسائل", () => {
  it("يرسل الرقم بدون +", () => {
    expect(toProviderRecipient("+966512345678")).toBe("966512345678");
  });

  it("Unifonic: نموذج مرمّز ويرفض الرد الفاشل", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    await new UnifonicSms("sid", "Harah34", fetchMock).send("+966512345678", "مرحبا");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://el.cloud.unifonic.com/rest/SMS/messages");
    const form = new URLSearchParams(init.body as URLSearchParams);
    expect(form.get("Recipient")).toBe("966512345678");
    expect(form.get("AppSid")).toBe("sid");

    const bad = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, errorCode: "ER-01" }), { status: 200 }));
    await expect(new UnifonicSms("sid", "Harah34", bad).send("+966512345678", "x")).rejects.toThrow("ER-01");
  });

  it("Taqnyat: JSON مع توكن", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    await new TaqnyatSms("tok", "Harah34", fetchMock).send("+966512345678", "مرحبا");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.taqnyat.sa/v1/messages");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({ recipients: ["966512345678"], body: "مرحبا", sender: "Harah34" });

    const bad = vi.fn().mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(new TaqnyatSms("tok", "H", bad).send("+966512345678", "x")).rejects.toThrow("401");
  });
});

describe("أول حساب إدارة", () => {
  it("يعمل لصاحب الرقم فقط وقبل وجود أي مدير", () => {
    expect(shouldBootstrapAdmin("+966512345678", "+966512345678", 0)).toBe(true);
    expect(shouldBootstrapAdmin("+966512345678", "+966512345678", 1)).toBe(false);
    expect(shouldBootstrapAdmin("+966512345678", "+966511111111", 0)).toBe(false);
    expect(shouldBootstrapAdmin(null, "+966512345678", 0)).toBe(false);
  });
});
