import { describe, it, expect } from "vitest";
import { allowedTransitions, canEditEvents, canTransition, scoreFromEvents, validateNewEvent } from "./match.ts";
import { detectFileType, validateUpload } from "./files.ts";
import { resendReason, CONSENT_RESEND_COOLDOWN_MS } from "./consent.ts";
import { matchEventInput, parseRiyadhLocal, seasonInput, toRiyadhLocal, userRoleInput } from "./admin-validation.ts";
import { ruleFor } from "./access.ts";
import { missingFixtures, roundRobin } from "./schedule.ts";
import { LocalStorage, newKey } from "./storage.ts";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const now = new Date("2027-03-01T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const hour = 3_600_000;

describe("حالة المباراة", () => {
  it("المدرب يبدأ وينهي فقط، والإدارة تعيد الفتح وتلغي", () => {
    expect(canTransition("SCHEDULED", "LIVE", "COACH")).toBe(true);
    expect(canTransition("LIVE", "FINISHED", "COACH")).toBe(true);
    expect(canTransition("FINISHED", "LIVE", "COACH")).toBe(false);
    expect(canTransition("FINISHED", "LIVE", "ADMIN")).toBe(true);
    expect(canTransition("SCHEDULED", "CANCELLED", "COACH")).toBe(false);
    expect(canTransition("SCHEDULED", "FINISHED", "ADMIN")).toBe(false);
    expect(allowedTransitions("SCHEDULED", "COACH")).toEqual(["LIVE"]);
    expect(canEditEvents("LIVE")).toBe(true);
    expect(canEditEvents("FINISHED")).toBe(false);
  });

  it("النتيجة من الأهداف فقط", () => {
    const s = scoreFromEvents(
      [
        { type: "GOAL", playerTeamId: "h" },
        { type: "GOAL", playerTeamId: "h" },
        { type: "ASSIST", playerTeamId: "h" },
        { type: "YELLOW_CARD", playerTeamId: "a" },
        { type: "GOAL", playerTeamId: "a" },
      ],
      "h",
      "a",
    );
    expect(s).toEqual({ home: 2, away: 1 });
  });

  it("يتحقق من اللاعب وصانع الهدف والدقيقة", () => {
    const pt = new Map([["p1", "h"], ["p2", "h"], ["p3", "a"]]);
    expect(validateNewEvent({ type: "GOAL", playerId: "p1", assistPlayerId: "p2", minute: 30 }, pt)).toBeNull();
    expect(validateNewEvent({ type: "GOAL", playerId: "x" }, pt)).toMatch("ليس من فريقي");
    expect(validateNewEvent({ type: "GOAL", playerId: "p1", assistPlayerId: "p3" }, pt)).toMatch("نفس الفريق");
    expect(validateNewEvent({ type: "GOAL", playerId: "p1", assistPlayerId: "p1" }, pt)).toMatch("لا يكون هو");
    expect(validateNewEvent({ type: "YELLOW_CARD", playerId: "p1", assistPlayerId: "p2" }, pt)).toMatch("مع الهدف فقط");
    expect(validateNewEvent({ type: "RED_CARD", playerId: "p3", minute: 200 }, pt)).toMatch("الدقيقة");
  });
});

describe("الملفات المرفوعة", () => {
  const pdf = new TextEncoder().encode("%PDF-1.7 ...");
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const html = new TextEncoder().encode("<html><script>alert(1)</script>");

  it("يتعرف على النوع من المحتوى لا من الاسم", () => {
    expect(detectFileType(pdf)).toBe("pdf");
    expect(detectFileType(png)).toBe("png");
    expect(detectFileType(jpg)).toBe("jpeg");
    expect(detectFileType(html)).toBeNull();
  });

  it("يرفض الكبير والفارغ وغير المسموح", () => {
    expect(validateUpload(pdf, ["pdf"], 100)).toEqual({ kind: "pdf" });
    expect(validateUpload(pdf, ["pdf"], 5)).toHaveProperty("error");
    expect(validateUpload(new Uint8Array(), ["pdf"], 100)).toHaveProperty("error");
    expect(validateUpload(html, ["pdf", "png"], 100)).toHaveProperty("error");
    expect(validateUpload(png, ["pdf"], 100)).toHaveProperty("error");
  });

  it("التخزين المحلي يحفظ ويسترجع ويرفض المفاتيح الخطرة", async () => {
    const s = new LocalStorage(await mkdtemp(path.join(tmpdir(), "h34-")));
    const key = newKey("licenses", "pdf");
    await s.put(key, pdf);
    expect(key).toMatch(/^licenses\/[A-Za-z0-9_-]{43}\.pdf$/);
    expect(await s.get(key)).toEqual(Buffer.from(pdf));
    expect(await s.get("../../etc/passwd")).toBeNull();
    expect(await s.get("licenses/../../x.pdf")).toBeNull();
  });
});

describe("إعادة إرسال روابط الموافقة", () => {
  const req = (o: Partial<{ createdAt: Date; expiresAt: Date; sentAt: Date | null; respondedAt: Date | null; declined: boolean }> = {}) => ({
    createdAt: ago(2 * hour), expiresAt: new Date(now.getTime() + 10 * 24 * hour), sentAt: ago(2 * hour), respondedAt: null, declined: false, ...o,
  });

  it("يعيد لمن لم يصله أو فشل أو انتهى أو تأخر يومًا", () => {
    expect(resendReason({ hasParticipation: false, latest: null }, now)).toBe("none");
    expect(resendReason({ hasParticipation: false, latest: req({ sentAt: null }) }, now)).toBe("failed");
    expect(resendReason({ hasParticipation: false, latest: req({ expiresAt: ago(1) }) }, now)).toBe("expired");
    expect(resendReason({ hasParticipation: false, latest: req({ createdAt: ago(CONSENT_RESEND_COOLDOWN_MS) }) }, now)).toBe("pending");
  });

  it("لا يزعج من وافق أو رفض أو وصله رابط اليوم", () => {
    expect(resendReason({ hasParticipation: true, latest: null }, now)).toBeNull();
    expect(resendReason({ hasParticipation: false, latest: req({ respondedAt: ago(hour), declined: true }) }, now)).toBeNull();
    expect(resendReason({ hasParticipation: false, latest: req() }, now)).toBeNull();
  });
});

describe("مدخلات الإدارة", () => {
  it("الوقت بتوقيت السعودية", () => {
    expect(parseRiyadhLocal("2027-03-05T16:30")?.toISOString()).toBe("2027-03-05T13:30:00.000Z");
    expect(parseRiyadhLocal("2027-03-05")).toBeNull();
    expect(toRiyadhLocal(new Date("2027-03-05T13:30:00Z"))).toBe("2027-03-05T16:30");
  });

  it("الموسم: النهاية بعد البداية", () => {
    expect(seasonInput.safeParse({ name: "دوري جازان", region: "جازان", startDate: "2027-01-01", endDate: "2027-06-30" }).success).toBe(true);
    expect(seasonInput.safeParse({ name: "دوري جازان", region: "جازان", startDate: "2027-06-30", endDate: "2027-01-01" }).success).toBe(false);
  });

  it("الدور والجوال والحدث", () => {
    expect(userRoleInput.parse({ phone: "0512345678", name: "سالم علي", role: "COACH" }).phone).toBe("+966512345678");
    expect(userRoleInput.safeParse({ phone: "0512345678", name: "سالم علي", role: "KING" }).success).toBe(false);
    expect(matchEventInput.parse({ type: "GOAL", playerId: "p1", assistPlayerId: "", minute: "" })).toEqual({
      type: "GOAL", playerId: "p1", assistPlayerId: null, minute: null,
    });
    expect(matchEventInput.parse({ type: "RED_CARD", playerId: "p1", minute: "44" }).minute).toBe(44);
    expect(matchEventInput.safeParse({ type: "ASSIST", playerId: "p1" }).success).toBe(false);
  });

  it("مسارات الإدارة والطلبات محمية", () => {
    expect(ruleFor("/admin/teams/x")?.roles).toEqual(["ADMIN"]);
    expect(ruleFor("/api/admin/files")?.roles).toEqual(["ADMIN"]);
    expect(ruleFor("/apply")?.roles).toBe("any");
  });
});

describe("فريق يُعتمد بعد القرعة", () => {
  it("يضيف مبارياته فقط في جولات جديدة بلا تعارض", () => {
    const old = roundRobin(["a", "b", "c", "d"]);
    const extra = missingFixtures(["a", "b", "c", "d", "e"], old, 3);
    expect(extra.length).toBe(4);
    expect(extra.every((f) => f.homeTeamId === "e" || f.awayTeamId === "e")).toBe(true);
    expect(Math.min(...extra.map((f) => f.round))).toBe(4);
    for (const r of new Set(extra.map((f) => f.round))) {
      const inRound = extra.filter((f) => f.round === r).flatMap((f) => [f.homeTeamId, f.awayTeamId]);
      expect(new Set(inRound).size).toBe(inRound.length);
    }
    expect(missingFixtures(["a", "b", "c", "d"], old, 3)).toEqual([]);
  });

  it("فريقان جديدان يتقابلان أيضًا", () => {
    const extra = missingFixtures(["a", "b", "x", "y"], [{ homeTeamId: "a", awayTeamId: "b" }], 1);
    expect(extra.length).toBe(5);
    expect(extra.some((f) => [f.homeTeamId, f.awayTeamId].sort().join() === "x,y")).toBe(true);
  });
});
