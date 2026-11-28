"use server";

import { revalidatePath } from "next/cache";
import type { ApprovalStatus, MatchStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { runAction, type ActionState } from "@/lib/action-state";
import { matchAssignInput, seasonInput, userRoleInput } from "@/lib/admin-validation";
import { resendTeamConsent } from "@/lib/consent-service";
import { generateSeasonSchedule } from "@/lib/schedule-service";
import { setMatchStatus } from "@/lib/match-service";

// كل إجراء هنا يتحقق من دور الإدارة بنفسه، ولا يعتمد على حماية الصفحة.

export async function setTeamStatus(teamId: string, status: ApprovalStatus, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const team = await db.team.findUnique({ where: { id: teamId } });
    if (!team) return { error: "الفريق غير موجود" };
    await db.$transaction([
      db.team.update({ where: { id: teamId }, data: { status } }),
      audit(db, admin.id, "team.status", "Team", teamId, { from: team.status, to: status }),
    ]);
    revalidatePath("/admin", "layout");
    return { ok: status === "APPROVED" ? "تم اعتماد الفريق" : status === "REJECTED" ? "تم رفض الفريق" : "أُعيد الفريق للمراجعة" };
  });
}

export async function resendConsent(teamId: string, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const r = await resendTeamConsent(teamId);
    await audit(db, admin.id, "team.consent.resend", "Team", teamId, r);
    revalidatePath(`/admin/teams/${teamId}`);
    if (r.sent + r.failed === 0) return { ok: "لا يوجد من يحتاج رابطًا الآن (وافقوا، أو رفضوا، أو وصلهم رابط خلال 24 ساعة)" };
    return r.failed ? { error: `أُرسل ${r.sent}، وتعذّر الإرسال إلى ${r.failed}` } : { ok: `أُرسل الرابط إلى ${r.sent} من أولياء الأمور` };
  });
}

export async function upsertUserRole(_s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const input = userRoleInput.parse(Object.fromEntries(form));
    const existing = await db.user.findUnique({ where: { phone: input.phone } });
    if (existing?.id === admin.id && input.role !== "ADMIN") return { error: "لا يمكنك سحب صلاحية الإدارة من نفسك" };

    const user = await db.$transaction(async (tx) => {
      const u = existing
        ? await tx.user.update({ where: { id: existing.id }, data: { role: input.role, name: input.name } })
        : await tx.user.create({ data: { phone: input.phone, name: input.name, role: input.role } });
      // منح دور المدرب أو الكشّاف من الإدارة مباشرة يعني اعتماده (المدرب يحتاج رخصة مرفوعة أولًا)
      let needsLicense = false;
      if (input.role === "COACH") {
        const p = await tx.coachProfile.findUnique({ where: { userId: u.id } });
        if (p) await tx.coachProfile.update({ where: { userId: u.id }, data: { verified: true, verifiedAt: new Date(), rejectedAt: null } });
        else needsLicense = true;
      }
      if (input.role === "SCOUT") {
        await tx.scoutProfile.upsert({
          where: { userId: u.id },
          update: { verified: true, rejectedAt: null },
          create: { userId: u.id, organization: "—", verified: true },
        });
      }
      await audit(tx, admin.id, "user.role", "User", u.id, { from: existing?.role ?? null, to: input.role });
      return { u, needsLicense };
    });
    revalidatePath("/admin/people");
    if (user.needsLicense) {
      return { ok: `تم منح دور المدرب لـ${input.name}. لن يدير المباريات حتى يرفع رخصته من صفحة «طلب اعتماد» وتعتمدها.` };
    }
    return { ok: existing ? `تم تحديث ${input.name}` : `تمت إضافة ${input.name}` };
  });
}

export async function reviewApplication(userId: string, kind: "coach" | "scout", approve: boolean, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const now = new Date();
    await db.$transaction(async (tx) => {
      if (kind === "coach") {
        await tx.coachProfile.update({
          where: { userId },
          data: approve ? { verified: true, verifiedAt: now, rejectedAt: null } : { verified: false, verifiedAt: null, rejectedAt: now },
        });
      } else {
        await tx.scoutProfile.update({ where: { userId }, data: approve ? { verified: true, rejectedAt: null } : { verified: false, rejectedAt: now } });
      }
      if (approve) await tx.user.update({ where: { id: userId }, data: { role: kind === "coach" ? "COACH" : "SCOUT" } });
      await audit(tx, admin.id, `${kind}.review`, "User", userId, { approve });
    });
    revalidatePath("/admin", "layout");
    return { ok: approve ? "تم الاعتماد" : "تم رفض الطلب" };
  });
}

export async function createSeason(_s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const input = seasonInput.parse(Object.fromEntries(form));
    const season = await db.season.create({
      data: {
        name: input.name,
        region: input.region,
        startDate: new Date(`${input.startDate}T00:00:00+03:00`),
        endDate: new Date(`${input.endDate}T23:59:59+03:00`),
      },
    });
    await audit(db, admin.id, "season.create", "Season", season.id, { name: input.name, region: input.region });
    revalidatePath("/admin/seasons");
    return { ok: `تم إنشاء ${season.name}` };
  });
}

export async function generateSchedule(seasonId: string, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const r = await generateSeasonSchedule(seasonId);
    await audit(db, admin.id, "season.schedule", "Season", seasonId, r);
    revalidatePath(`/admin/seasons/${seasonId}`);
    const parts = [`تم إنشاء ${r.created} مباراة`];
    if (r.added) parts.push(`وأُضيفت ${r.added} مباراة لفرق اعتُمدت بعد القرعة`);
    if (r.skippedGroups.length) parts.push(`${r.skippedGroups.length} مجموعة قرعتها مكتملة`);
    if (r.tooSmallGroups.length) parts.push(`${r.tooSmallGroups.length} مجموعة فيها فريق واحد فقط`);
    return { ok: parts.join("، ") };
  });
}

export async function assignMatch(matchId: string, _s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const input = matchAssignInput.parse(Object.fromEntries(form));
    const match = await db.match.findUnique({ where: { id: matchId } });
    if (!match) return { error: "المباراة غير موجودة" };
    if (input.coachId) {
      const coach = await db.user.findFirst({ where: { id: input.coachId, role: "COACH", coachProfile: { verified: true } } });
      if (!coach) return { error: "المدرب غير معتمد" };
    }
    await db.$transaction([
      db.match.update({ where: { id: matchId }, data: input }),
      audit(db, admin.id, "match.assign", "Match", matchId, {
        coachId: input.coachId, scheduledAt: input.scheduledAt?.toISOString() ?? null, venue: input.venue,
      }),
    ]);
    revalidatePath(`/admin/seasons/${match.seasonId}`);
    return { ok: "تم الحفظ" };
  });
}

export async function adminMatchStatus(matchId: string, to: MatchStatus, _s: ActionState, _f: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireRole("ADMIN");
    const r = await setMatchStatus(matchId, to, admin);
    if (!r.ok) return { error: r.error };
    revalidatePath("/admin", "layout");
    return { ok: "تم تغيير الحالة" };
  });
}
