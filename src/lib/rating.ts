import type { CriterionKey } from "./constants.ts";

export type Scores = Record<CriterionKey, number>;

export const SCORE_MIN = 1;
export const SCORE_MAX = 10;

/** يتأكد أن كل معيار رقم صحيح من 1 إلى 10 */
export function validateScores(s: Scores): string[] {
  const errors: string[] = [];
  for (const [k, v] of Object.entries(s)) {
    if (!Number.isInteger(v) || v < SCORE_MIN || v > SCORE_MAX) {
      errors.push(`قيمة ${k} يجب أن تكون رقمًا صحيحًا من ${SCORE_MIN} إلى ${SCORE_MAX}`);
    }
  }
  return errors;
}

/** متوسط تقييم واحد (المعايير الأربعة بوزن متساوٍ) */
export function evaluationAverage(s: Scores): number {
  return (s.technical + s.physical + s.tactical + s.discipline) / 4;
}

export interface PlayerRatingSummary {
  overall: number | null; // متوسط كل التقييمات، مقرّب لرقم عشري واحد
  count: number;
  byCriterion: Scores | null;
}

/** ملخص تقييمات لاعب عبر كل مبارياته */
export function summarizeRatings(evals: Scores[]): PlayerRatingSummary {
  if (evals.length === 0) return { overall: null, count: 0, byCriterion: null };
  const sum: Scores = { technical: 0, physical: 0, tactical: 0, discipline: 0 };
  for (const e of evals) {
    sum.technical += e.technical;
    sum.physical += e.physical;
    sum.tactical += e.tactical;
    sum.discipline += e.discipline;
  }
  const n = evals.length;
  const round1 = (x: number) => Math.round(x * 10) / 10;
  const byCriterion: Scores = {
    technical: round1(sum.technical / n),
    physical: round1(sum.physical / n),
    tactical: round1(sum.tactical / n),
    discipline: round1(sum.discipline / n),
  };
  const overall = round1(evals.reduce((a, e) => a + evaluationAverage(e), 0) / n);
  return { overall, count: n, byCriterion };
}

export type MatchEvaluation = Scores & { matchId: string; matchDate: Date; round: number; opponent: string };

export type TrendPoint = { matchId: string; date: Date; round: number; opponent: string; average: number; evaluations: number };

/** تطور التقييم: نقطة لكل مباراة (متوسط تقييمات المدربين فيها)، مرتبة زمنيًا */
export function ratingTrend(evals: MatchEvaluation[]): TrendPoint[] {
  const byMatch = new Map<string, MatchEvaluation[]>();
  for (const e of evals) byMatch.set(e.matchId, [...(byMatch.get(e.matchId) ?? []), e]);
  return [...byMatch.values()]
    .map((list) => ({
      matchId: list[0].matchId,
      date: list[0].matchDate,
      round: list[0].round,
      opponent: list[0].opponent,
      average: Math.round((list.reduce((a, e) => a + evaluationAverage(e), 0) / list.length) * 10) / 10,
      evaluations: list.length,
    }))
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.round - b.round);
}

/** الفرق بين متوسط آخر 3 مباريات وأول 3: موجب = تحسّن */
export function trendDelta(points: TrendPoint[]): number | null {
  if (points.length < 4) return null;
  const k = Math.min(3, Math.floor(points.length / 2));
  const avg = (xs: TrendPoint[]) => xs.reduce((a, p) => a + p.average, 0) / xs.length;
  return Math.round((avg(points.slice(-k)) - avg(points.slice(0, k))) * 10) / 10;
}
