// مراحل التصفيات والتأهل (منطق خالص)
import type { Stage } from "@prisma/client";
import type { StandingRow } from "./standings.ts";

export const STAGE_LABELS: Record<Stage, string> = {
  NEIGHBORHOOD: "دوري الحارة",
  GOVERNORATE: "المحافظة",
  REGION: "المنطقة",
  NATIONAL: "النهائيات الوطنية",
};

export const NEXT_STAGE: Partial<Record<Stage, Stage>> = {
  NEIGHBORHOOD: "GOVERNORATE",
  GOVERNORATE: "REGION",
  REGION: "NATIONAL",
};

/** كم فريقًا يتأهل من كل مجموعة إلى المرحلة التالية */
export const QUALIFY_COUNT: Partial<Record<Stage, number>> = {
  NEIGHBORHOOD: 4, // أفضل 4 في دوري الحارة يلعبون بطولة المحافظة
  GOVERNORATE: 1, // بطل المحافظة إلى المنطقة
  REGION: 1, // بطل المنطقة إلى النهائيات
};

/** اسم الموسم الوطني (منطقة الموسم) */
export const NATIONAL_REGION = "المملكة";

export type GroupMatch = { status: string };

/** المجموعة مكتملة إذا لم يبق فيها مباراة لم تُلعب */
export function groupComplete(matches: GroupMatch[]): boolean {
  return matches.length > 0 && matches.every((m) => m.status === "FINISHED" || m.status === "CANCELLED");
}

/** المتأهلون من ترتيب مجموعة مكتملة */
export function qualifiers(rows: StandingRow[], count: number): string[] {
  return rows.slice(0, count).map((r) => r.teamId);
}

/**
 * اسم مجموعة المرحلة التالية: المحافظة تبقى كما هي، المنطقة تجمع محافظات المنطقة،
 * والنهائيات تجمع أبطال المناطق. (يُخزَّن في Match.governorate لكل المراحل.)
 */
export function nextGroupName(next: Stage, from: { governorate: string; region: string }): string {
  if (next === "GOVERNORATE") return from.governorate;
  if (next === "REGION") return from.region;
  return STAGE_LABELS.NATIONAL;
}
