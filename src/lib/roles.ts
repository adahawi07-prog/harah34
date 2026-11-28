import type { Role } from "@prisma/client";

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "الإدارة",
  COACH: "مدرب",
  TEAM_MANAGER: "مسؤول فريق",
  GUARDIAN: "ولي أمر",
  SCOUT: "كشّاف",
  OFFICIAL: "جهة رسمية",
};
