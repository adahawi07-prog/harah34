import { describe, it, expect } from "vitest";
import { ageGroupForBirthYear, fitsAgeGroup, isMinor } from "./age.ts";
import { normalizeSaudiPhone, maskPhone } from "./phone.ts";
import { roundRobin } from "./schedule.ts";
import { computeStandings } from "./standings.ts";
import { summarizeRatings, validateScores } from "./rating.ts";
import { parsePlayersText } from "./import-form.ts";

describe("الأعمار", () => {
  it("يحدد الفئة من سنة الميلاد", () => {
    expect(ageGroupForBirthYear(2011)).toBe("U2009_2011");
    expect(ageGroupForBirthYear(2014)).toBe("U2012_2014");
    expect(ageGroupForBirthYear(2005)).toBeNull();
    expect(fitsAgeGroup(2008, "U2006_2008")).toBe(true);
    expect(fitsAgeGroup(2009, "U2006_2008")).toBe(false);
  });
  it("يعتبر اللاعب قاصرًا بحذر", () => {
    expect(isMinor(2011, 2027)).toBe(true);
    expect(isMinor(2006, 2027)).toBe(false);
  });
});

describe("الجوال", () => {
  it("يوحّد الصيغ", () => {
    expect(normalizeSaudiPhone("0512345678")).toBe("+966512345678");
    expect(normalizeSaudiPhone("+966 51 234 5678")).toBe("+966512345678");
    expect(normalizeSaudiPhone("٠٥١٢٣٤٥٦٧٨")).toBe("+966512345678");
    expect(normalizeSaudiPhone("0412345678")).toBeNull();
    expect(maskPhone("+966512345678")).toBe("05XXXXX678");
  });
});

describe("القرعة", () => {
  it("كل فريق يقابل الباقين مرة واحدة", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const f = roundRobin(ids);
    expect(f.length).toBe(10);
    const pairs = new Set(f.map((x) => [x.homeTeamId, x.awayTeamId].sort().join("-")));
    expect(pairs.size).toBe(10);
    for (const r of new Set(f.map((x) => x.round))) {
      const inRound = f.filter((x) => x.round === r).flatMap((x) => [x.homeTeamId, x.awayTeamId]);
      expect(new Set(inRound).size).toBe(inRound.length);
    }
  });
});

describe("الترتيب", () => {
  it("يرتب بالنقاط ثم فارق الأهداف", () => {
    const teams = [
      { id: "a", name: "النجوم" },
      { id: "b", name: "الصقور" },
      { id: "c", name: "الأمل" },
    ];
    const rows = computeStandings(teams, [
      { homeTeamId: "a", awayTeamId: "b", homeScore: 2, awayScore: 0 },
      { homeTeamId: "b", awayTeamId: "c", homeScore: 3, awayScore: 1 },
      { homeTeamId: "c", awayTeamId: "a", homeScore: 1, awayScore: 1 },
    ]);
    expect(rows.map((r) => r.teamId)).toEqual(["a", "b", "c"]);
    expect(rows[0].points).toBe(4);
    expect(rows[1].goalDiff).toBe(0);
  });
});

describe("التقييم", () => {
  it("يرفض القيم خارج 1–10 ويحسب المتوسط", () => {
    expect(validateScores({ technical: 11, physical: 5, tactical: 5, discipline: 5 }).length).toBe(1);
    const s = summarizeRatings([
      { technical: 8, physical: 7, tactical: 6, discipline: 9 },
      { technical: 6, physical: 7, tactical: 8, discipline: 9 },
    ]);
    expect(s.overall).toBe(7.5);
    expect(s.byCriterion?.technical).toBe(7);
  });
});

describe("استيراد الفورم", () => {
  it("يحلل الأسطر الصحيحة ويرجع أخطاء الخاطئة", () => {
    const text = [
      "أحمد محمد علي – 2011 – جناح أيمن – 0512345678",
      "سالم عبدالله حسن - 2010 - حارس - ٠٥٥٥٥٥٥٥٥٥",
      "فهد – 2011 – وسط – 0511111111",
      "ناقص – 2011",
    ].join("\n");
    const { players, errors } = parsePlayersText(text);
    expect(players.length).toBe(2);
    expect(players[0].position).toBe("WINGER");
    expect(players[1].position).toBe("GOALKEEPER");
    expect(players[1].guardianPhone).toBe("+966555555555");
    expect(errors.map((e) => e.line)).toEqual([3, 4]);
  });
});
