"use server";

import { revalidatePath } from "next/cache";
import type { ConsentScope } from "@prisma/client";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { runAction, type ActionState } from "@/lib/action-state";
import { respondContactRequest } from "@/lib/contact-service";

/**
 * ولي الأمر يمنح موافقة أو يسحبها بنفسه. يثبت أنه ولي الأمر بدخوله برقم الجوال المسجّل للاعب.
 * سحب المشاركة يسحب كل الموافقات الأخرى معه.
 */
export async function setConsent(playerId: string, scope: ConsentScope, grant: boolean, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireRole();
    const player = await db.player.findUnique({ where: { id: playerId }, select: { guardianPhone: true, fullName: true } });
    if (!player || player.guardianPhone !== user.phone) return { error: "هذا اللاعب غير مسجّل برقمك" };
    if (grant && scope !== "PARTICIPATION") {
      const participation = await db.guardianConsent.findFirst({ where: { playerId, scope: "PARTICIPATION", revokedAt: null } });
      if (!participation) return { error: "وافق على المشاركة أولًا" };
    }
    const now = new Date();
    const scopes: ConsentScope[] = !grant && scope === "PARTICIPATION" ? ["PARTICIPATION", "MEDIA", "SCOUT_VISIBLE"] : [scope];
    await db.$transaction(async (tx) => {
      for (const s of scopes) {
        if (grant) {
          await tx.guardianConsent.upsert({
            where: { playerId_scope: { playerId, scope: s } },
            update: { revokedAt: null, grantedAt: now, guardianPhone: user.phone },
            create: { playerId, scope: s, guardianPhone: user.phone, grantedAt: now },
          });
        } else {
          await tx.guardianConsent.updateMany({ where: { playerId, scope: s, revokedAt: null }, data: { revokedAt: now } });
        }
      }
      await audit(tx, user.id, grant ? "consent.grant" : "consent.revoke", "Player", playerId, { scopes });
    });
    revalidatePath("/guardian");
    return { ok: grant ? "تم حفظ موافقتك" : "تم سحب الموافقة" };
  });
}

export async function answerContact(requestId: string, accept: boolean, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireRole();
    const r = await respondContactRequest(user, requestId, accept);
    if (!r.ok) return { error: r.error };
    revalidatePath("/guardian");
    return { ok: accept ? "أرسلنا لك رقم الكشّاف برسالة نصية، والتواصل بمبادرتك" : "أبلغنا الكشّاف باعتذارك" };
  });
}
