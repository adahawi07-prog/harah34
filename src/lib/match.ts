// منطق المباراة أثناء اللعب (خالص)
import type { MatchEventType, MatchStatus, Role } from "@prisma/client";

export const EVENT_LABELS: Record<MatchEventType, string> = {
  GOAL: "هدف",
  ASSIST: "صناعة هدف",
  YELLOW_CARD: "بطاقة صفراء",
  RED_CARD: "بطاقة حمراء",
};

export const STATUS_LABELS: Record<MatchStatus, string> = {
  SCHEDULED: "لم تبدأ",
  LIVE: "جارية",
  FINISHED: "انتهت",
  CANCELLED: "ملغاة",
};

/**
 * الانتقالات المسموحة لحالة المباراة.
 * المدرب: يبدأ المباراة وينهيها فقط. الإدارة: تعيد فتح المنتهية وتلغي وتعيد جدولة الملغاة.
 */
const TRANSITIONS: Record<MatchStatus, { to: MatchStatus; adminOnly: boolean }[]> = {
  SCHEDULED: [{ to: "LIVE", adminOnly: false }, { to: "CANCELLED", adminOnly: true }],
  LIVE: [{ to: "FINISHED", adminOnly: false }, { to: "SCHEDULED", adminOnly: true }],
  FINISHED: [{ to: "LIVE", adminOnly: true }],
  CANCELLED: [{ to: "SCHEDULED", adminOnly: true }],
};

export function canTransition(from: MatchStatus, to: MatchStatus, role: Role): boolean {
  return TRANSITIONS[from].some((t) => t.to === to && (!t.adminOnly || role === "ADMIN"));
}

export function allowedTransitions(from: MatchStatus, role: Role): MatchStatus[] {
  return TRANSITIONS[from].filter((t) => !t.adminOnly || role === "ADMIN").map((t) => t.to);
}

/** الأحداث تُسجّل أثناء المباراة فقط. الإدارة تعيد فتح المنتهية للتصحيح. */
export function canEditEvents(status: MatchStatus): boolean {
  return status === "LIVE";
}

/** النتيجة تُحسب من الأهداف المسجلة، فلا تختلف النتيجة عن قائمة الهدافين أبدًا */
export function scoreFromEvents(
  events: { type: MatchEventType; playerTeamId: string }[],
  homeTeamId: string,
  awayTeamId: string,
): { home: number; away: number } {
  let home = 0;
  let away = 0;
  for (const e of events) {
    if (e.type !== "GOAL") continue;
    if (e.playerTeamId === homeTeamId) home++;
    else if (e.playerTeamId === awayTeamId) away++;
  }
  return { home, away };
}

export type NewEvent = { type: "GOAL" | "YELLOW_CARD" | "RED_CARD"; playerId: string; assistPlayerId?: string | null; minute?: number | null };

/** يتحقق من حدث جديد مقابل لاعبي المباراة. يرجع رسالة الخطأ أو null */
export function validateNewEvent(
  e: NewEvent,
  playerTeam: Map<string, string>, // playerId → teamId (اللاعبون الموافَق عليهم فقط)
): string | null {
  const team = playerTeam.get(e.playerId);
  if (!team) return "اللاعب ليس من فريقي المباراة أو لم يوافق ولي أمره";
  if (e.minute != null && (e.minute < 0 || e.minute > 130)) return "الدقيقة غير صحيحة";
  if (e.assistPlayerId) {
    if (e.type !== "GOAL") return "صانع الهدف يُسجّل مع الهدف فقط";
    if (e.assistPlayerId === e.playerId) return "صانع الهدف لا يكون هو المسجّل";
    if (playerTeam.get(e.assistPlayerId) !== team) return "صانع الهدف لازم يكون من نفس الفريق";
  }
  return null;
}
