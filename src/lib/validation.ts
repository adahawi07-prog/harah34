import { z } from "zod";
import { AGE_GROUPS, JAZAN_GOVERNORATES, POSITIONS, TEAM_SIZE, type AgeGroupKey } from "./constants.ts";
import { fitsAgeGroup } from "./age.ts";
import { normalizeSaudiPhone } from "./phone.ts";

const saudiPhone = z
  .string()
  .transform((v, ctx) => {
    const n = normalizeSaudiPhone(v);
    if (!n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "اكتب الرقم بصيغة 05XXXXXXXX" });
      return z.NEVER;
    }
    return n;
  });

const ageGroupKeys = Object.keys(AGE_GROUPS) as [AgeGroupKey, ...AgeGroupKey[]];
const positionKeys = Object.keys(POSITIONS) as [keyof typeof POSITIONS, ...(keyof typeof POSITIONS)[]];

export const playerInput = z.object({
  fullName: z
    .string()
    .trim()
    .min(5, "اكتب الاسم الثلاثي")
    .refine((v) => v.split(/\s+/).length >= 3, "اكتب الاسم الثلاثي"),
  birthYear: z.coerce.number().int().min(2000).max(2020),
  position: z.enum(positionKeys),
  guardianPhone: saudiPhone,
  isCaptain: z.boolean().default(false),
});

export const teamRegistrationInput = z
  .object({
    name: z.string().trim().min(2, "اكتب اسم الفريق").max(40),
    governorate: z.enum(JAZAN_GOVERNORATES, { message: "اختر المحافظة" }),
    neighborhood: z.string().trim().min(2, "اكتب اسم الحي أو القرية"),
    ageGroup: z.enum(ageGroupKeys),
    managerName: z.string().trim().min(3, "اكتب اسم مسؤول الفريق"),
    managerPhone: saudiPhone,
    pitchType: z.enum(["GRASS", "DIRT", "NONE"]),
    pitchMapUrl: z.string().url("الرابط غير صحيح").optional().or(z.literal("")),
    players: z
      .array(playerInput)
      .min(TEAM_SIZE.min, `أقل عدد للاعبين ${TEAM_SIZE.min}`)
      .max(TEAM_SIZE.max, `أكثر عدد للاعبين ${TEAM_SIZE.max}`),
    consents: z.object({
      guardiansApproved: z.literal(true, { errorMap: () => ({ message: "لازم إقرار موافقة أولياء الأمور" }) }),
      agesCorrect: z.literal(true, { errorMap: () => ({ message: "لازم الإقرار بصحة الأعمار" }) }),
      mediaRules: z.literal(true, { errorMap: () => ({ message: "لازم الموافقة على قواعد التصوير" }) }),
      leagueRules: z.literal(true, { errorMap: () => ({ message: "لازم الالتزام بلوائح الدوري" }) }),
    }),
  })
  .superRefine((t, ctx) => {
    t.players.forEach((p, i) => {
      if (!fitsAgeGroup(p.birthYear, t.ageGroup)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["players", i, "birthYear"],
          message: `سنة ميلاد ${p.fullName} خارج فئة الفريق (${AGE_GROUPS[t.ageGroup].label})`,
        });
      }
    });
    if (!t.players.some((p) => p.position === "GOALKEEPER")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["players"], message: "لازم يكون في الفريق حارس مرمى" });
    }
    if (t.players.filter((p) => p.isCaptain).length !== 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["players"], message: "اختر كابتن واحد للفريق" });
    }
    const names = t.players.map((p) => p.fullName.replace(/\s+/g, " "));
    if (new Set(names).size !== names.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["players"], message: "في لاعب مكرر في القائمة" });
    }
  });

export type TeamRegistrationInput = z.input<typeof teamRegistrationInput>;

export const evaluationInput = z.object({
  matchId: z.string().min(1),
  evaluations: z
    .array(
      z.object({
        playerId: z.string().min(1),
        technical: z.number().int().min(1).max(10),
        physical: z.number().int().min(1).max(10),
        tactical: z.number().int().min(1).max(10),
        discipline: z.number().int().min(1).max(10),
        notes: z.string().max(500).optional(),
      }),
    )
    .min(1),
});

/** يحوّل أخطاء Zod لرسائل عربية مختصرة للواجهة */
export function zodMessages(err: z.ZodError): string[] {
  return [...new Set(err.issues.map((i) => i.message))];
}
