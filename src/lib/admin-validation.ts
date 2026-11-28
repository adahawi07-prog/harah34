// التحقق من مدخلات الإدارة والمدربين
import { z } from "zod";
import { normalizeSaudiPhone } from "./phone.ts";

export const saudiPhone = z.string().transform((v, ctx) => {
  const n = normalizeSaudiPhone(v);
  if (!n) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "اكتب الرقم بصيغة 05XXXXXXXX" });
    return z.NEVER;
  }
  return n;
});

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "اكتب التاريخ كاملًا");

export const seasonInput = z
  .object({
    name: z.string().trim().min(3, "اكتب اسم الموسم").max(80),
    region: z.string().trim().min(2, "اكتب المنطقة"),
    startDate: dateOnly,
    endDate: dateOnly,
  })
  .refine((s) => s.endDate > s.startDate, { message: "تاريخ النهاية لازم يكون بعد البداية" });

export const STAFF_ROLES = ["ADMIN", "COACH", "SCOUT", "TEAM_MANAGER", "GUARDIAN", "OFFICIAL"] as const;

export const userRoleInput = z.object({
  phone: saudiPhone,
  name: z.string().trim().min(3, "اكتب الاسم").max(60),
  role: z.enum(STAFF_ROLES),
});

/** وقت المباراة من حقل datetime-local بتوقيت السعودية (UTC+3) */
export function parseRiyadhLocal(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00+03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** العكس: Date ← نص لحقل datetime-local بتوقيت السعودية */
export function toRiyadhLocal(d: Date): string {
  return new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 16);
}

export const matchAssignInput = z.object({
  coachId: z.string().optional().transform((v) => v || null),
  scheduledAt: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const d = parseRiyadhLocal(v);
      if (!d) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "الوقت غير صحيح" });
        return z.NEVER;
      }
      return d;
    }),
  venue: z.string().trim().max(120).optional().transform((v) => v || null),
});

export const coachApplicationInput = z.object({
  name: z.string().trim().min(3, "اكتب اسمك الكامل").max(60),
  licenseLevel: z.enum(["C", "B", "A", "PRO"], { message: "اختر مستوى الرخصة" }),
  licenseNumber: z.string().trim().min(3, "اكتب رقم الرخصة").max(40),
});

export const scoutApplicationInput = z.object({
  name: z.string().trim().min(3, "اكتب اسمك الكامل").max(60),
  organization: z.string().trim().min(2, "اكتب اسم النادي أو الأكاديمية").max(80),
});

export const matchEventInput = z.object({
  type: z.enum(["GOAL", "YELLOW_CARD", "RED_CARD"]),
  playerId: z.string().min(1, "اختر اللاعب"),
  assistPlayerId: z.string().optional().transform((v) => v || null),
  minute: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || Number.isInteger(v), "الدقيقة لازم تكون رقمًا"),
});
