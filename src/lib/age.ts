import { AGE_GROUPS, type AgeGroupKey } from "./constants.ts";

/** الفئة العمرية المناسبة لسنة ميلاد، أو null إذا كانت خارج الفئات */
export function ageGroupForBirthYear(birthYear: number): AgeGroupKey | null {
  for (const [key, g] of Object.entries(AGE_GROUPS) as [AgeGroupKey, (typeof AGE_GROUPS)[AgeGroupKey]][]) {
    if (birthYear >= g.from && birthYear <= g.to) return key;
  }
  return null;
}

/** هل سنة الميلاد ضمن فئة الفريق؟ */
export function fitsAgeGroup(birthYear: number, group: AgeGroupKey): boolean {
  const g = AGE_GROUPS[group];
  return birthYear >= g.from && birthYear <= g.to;
}

/** العمر التقريبي في سنة معيّنة (حسب سنة الميلاد فقط) */
export function ageInYear(birthYear: number, year: number = new Date().getFullYear()): number {
  return year - birthYear;
}

/** هل اللاعب قاصر (أقل من 18 سنة) — نفترض الأسوأ عند غياب تاريخ الميلاد الكامل */
export function isMinor(birthYear: number, year: number = new Date().getFullYear()): boolean {
  return ageInYear(birthYear, year) <= 18;
}
