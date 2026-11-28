"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { runAction, type ActionState } from "@/lib/action-state";

/** الإدارة: تأكيد هوية اللاعب وسنة ميلاده من وثيقة رسمية (لا تُرفع الوثيقة، تُطّلع عليها الإدارة فقط) */
export async function setIdVerified(playerId: string, verified: boolean, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const p = await db.player.findUnique({ where: { id: playerId }, select: { teamId: true } });
    if (!p) return { error: "اللاعب غير موجود" };
    await db.$transaction([
      db.player.update({ where: { id: playerId }, data: { idVerified: verified, idVerifiedAt: verified ? new Date() : null } }),
      audit(db, admin.id, "player.id_verify", "Player", playerId, { verified }),
    ]);
    revalidatePath(`/players/${playerId}`);
    revalidatePath(`/admin/teams/${p.teamId}`);
    return { ok: verified ? "تم تأكيد الهوية والعمر" : "أُلغي التأكيد" };
  });
}
