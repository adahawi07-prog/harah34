"use server";

import { revalidatePath } from "next/cache";
import type { MatchStatus } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { runAction, type ActionState } from "@/lib/action-state";
import { matchEventInput } from "@/lib/admin-validation";
import { addMatchEvent, deleteMatchEvent, setMatchStatus } from "@/lib/match-service";

// المدرب المسند والمعتمد، أو الإدارة. التحقق التفصيلي في match-service.

export async function addEvent(matchId: string, _s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireRole("COACH");
    const input = matchEventInput.parse({
      type: form.get("type"),
      playerId: form.get("playerId"),
      assistPlayerId: form.get("assistPlayerId") ?? undefined,
      minute: form.get("minute") ?? undefined,
    });
    const r = await addMatchEvent(matchId, user, input);
    if (!r.ok) return { error: r.error };
    revalidatePath(`/coach/matches/${matchId}`);
    return { ok: "تم التسجيل" };
  });
}

export async function removeEvent(matchId: string, eventId: string, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireRole("COACH");
    const r = await deleteMatchEvent(matchId, eventId, user);
    if (!r.ok) return { error: r.error };
    revalidatePath(`/coach/matches/${matchId}`);
    return { ok: "تم الحذف" };
  });
}

export async function changeStatus(matchId: string, to: MatchStatus, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireRole("COACH");
    const r = await setMatchStatus(matchId, to, user);
    if (!r.ok) return { error: r.error };
    revalidatePath(`/coach/matches/${matchId}`);
    revalidatePath("/coach");
    return { ok: to === "LIVE" ? "بدأت المباراة" : to === "FINISHED" ? "انتهت المباراة وثُبّتت النتيجة" : "تم" };
  });
}
