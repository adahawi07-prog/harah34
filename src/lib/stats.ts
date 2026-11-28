// أرقام مجمّعة للجهات الرسمية (منطق خالص)

/** أقل عدد لاعبين لعرض متوسط مجموعة، حتى لا يُستنتج تقييم لاعب بعينه */
export const MIN_GROUP = 5;

export function suppressedAverage(values: number[], min = MIN_GROUP): number | null {
  if (values.length < min) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

export function percent(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 100);
}

/** عدّ حسب مفتاح، مرتب تنازليًا */
export function countBy<T>(items: T[], key: (t: T) => string): { key: string; count: number }[] {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return [...m].map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "ar"));
}
