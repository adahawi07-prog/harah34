"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { runAction, type ActionState } from "@/lib/action-state";
import { isPlan } from "@/lib/subscription";
import { startCheckout } from "@/lib/payment-service";
import { sendContactRequest } from "@/lib/contact-service";
import { relationTo } from "@/lib/player-access";
import { playerContext, viewerFor } from "@/lib/player-service";

export async function subscribe(plan: string, _s: ActionState, _f: FormData): Promise<ActionState> {
  let url: string | null = null;
  const result = await runAction(async () => {
    const user = await requireRole("SCOUT");
    if (!isPlan(plan)) return { error: "خطة غير معروفة" };
    const r = await startCheckout(user, plan);
    if ("error" in r) return { error: r.error };
    url = r.url;
    return null;
  });
  if (url) redirect(url);
  return result;
}

export async function requestContact(playerId: string, _s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const scout = await requireRole("SCOUT");
    const r = await sendContactRequest(scout, playerId, String(form.get("message") ?? ""));
    if (!r.ok) return { error: r.error };
    revalidatePath(`/players/${playerId}`);
    return { ok: "أُرسل طلبك لولي الأمر. سنبلغك برده." };
  });
}

async function ownList(scoutId: string, listId: string) {
  return db.shortlist.findFirst({ where: { id: listId, scoutId } });
}

export async function createList(_s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const scout = await requireRole("SCOUT");
    const name = String(form.get("name") ?? "").trim();
    if (name.length < 2 || name.length > 60) return { error: "اكتب اسمًا للقائمة" };
    if ((await db.shortlist.count({ where: { scoutId: scout.id } })) >= 30) return { error: "وصلت للحد الأقصى من القوائم" };
    await db.shortlist.create({ data: { scoutId: scout.id, name } });
    revalidatePath("/scouts/lists");
    return { ok: `أُنشئت قائمة «${name}»` };
  });
}

export async function deleteList(listId: string, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const scout = await requireRole("SCOUT");
    if (!(await ownList(scout.id, listId))) return { error: "القائمة غير موجودة" };
    await db.shortlist.delete({ where: { id: listId } });
    revalidatePath("/scouts/lists");
    return { ok: "حُذفت القائمة" };
  });
}

export async function addToList(playerId: string, _s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const scout = await requireRole("SCOUT");
    const ctx = await playerContext(playerId);
    if (!ctx || relationTo(await viewerFor(scout), ctx) !== "scout") return { error: "لا يمكنك إضافة هذا اللاعب" };
    let listId = String(form.get("listId") ?? "");
    const newName = String(form.get("newList") ?? "").trim();
    if (!listId && newName) listId = (await db.shortlist.create({ data: { scoutId: scout.id, name: newName.slice(0, 60) } })).id;
    if (!listId || !(await ownList(scout.id, listId))) return { error: "اختر قائمة أو اكتب اسم قائمة جديدة" };
    const note = String(form.get("note") ?? "").trim().slice(0, 300) || null;
    await db.shortlistItem.upsert({
      where: { shortlistId_playerId: { shortlistId: listId, playerId } },
      update: { note },
      create: { shortlistId: listId, playerId, note },
    });
    revalidatePath(`/players/${playerId}`);
    revalidatePath("/scouts/lists");
    return { ok: "أُضيف إلى القائمة" };
  });
}

export async function removeFromList(itemId: string, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const scout = await requireRole("SCOUT");
    const item = await db.shortlistItem.findFirst({ where: { id: itemId, shortlist: { scoutId: scout.id } } });
    if (!item) return { error: "غير موجود" };
    await db.shortlistItem.delete({ where: { id: itemId } });
    revalidatePath("/scouts/lists");
    return { ok: "أُزيل" };
  });
}
