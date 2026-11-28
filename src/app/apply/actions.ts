"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { runAction, type ActionState } from "@/lib/action-state";
import { coachApplicationInput, scoutApplicationInput } from "@/lib/admin-validation";
import { CONTENT_TYPES, LICENSE_UPLOAD, validateUpload } from "@/lib/files";
import { getStorage, newKey } from "@/lib/storage";

export async function applyAsCoach(_s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireRole();
    const input = coachApplicationInput.parse({
      name: form.get("name"), licenseLevel: form.get("licenseLevel"), licenseNumber: form.get("licenseNumber"),
    });
    const existing = await db.coachProfile.findUnique({ where: { userId: user.id } });
    if (existing?.verified) return { error: "حسابك معتمد كمدرب مسبقًا" };

    const file = form.get("license");
    let licenseFile = existing?.licenseFile ?? null;
    if (file instanceof File && file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const check = validateUpload(bytes, LICENSE_UPLOAD.kinds, LICENSE_UPLOAD.maxBytes);
      if ("error" in check) return { error: check.error };
      licenseFile = newKey("licenses", check.kind);
      await getStorage().put(licenseFile, bytes, CONTENT_TYPES[check.kind]);
    }
    if (!licenseFile) return { error: "ارفع صورة الرخصة أو ملف PDF" };

    const data = { licenseLevel: input.licenseLevel, licenseNumber: input.licenseNumber, licenseFile, rejectedAt: null, appliedAt: new Date() };
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { name: input.name } }),
      db.coachProfile.upsert({ where: { userId: user.id }, update: data, create: { userId: user.id, ...data } }),
    ]);
    revalidatePath("/apply");
    return { ok: "وصل طلبك. ستراجع الإدارة رخصتك، ونفتح لك صفحة المدربين بعد الاعتماد." };
  });
}

export async function applyAsScout(_s: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireRole();
    const input = scoutApplicationInput.parse({ name: form.get("name"), organization: form.get("organization") });
    const existing = await db.scoutProfile.findUnique({ where: { userId: user.id } });
    if (existing?.verified) return { error: "حسابك معتمد ككشّاف مسبقًا" };
    const data = { organization: input.organization, rejectedAt: null, appliedAt: new Date() };
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { name: input.name } }),
      db.scoutProfile.upsert({ where: { userId: user.id }, update: data, create: { userId: user.id, ...data } }),
    ]);
    revalidatePath("/apply");
    return { ok: "وصل طلبك. ستتواصل معك الإدارة للتحقق من جهتك." };
  });
}
