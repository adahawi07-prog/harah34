// قواعد الوصول حسب الدور. منطق خالص يُستخدم في middleware (بدون قاعدة بيانات) وفي الصفحات والـAPI.
import type { Role } from "@prisma/client";

export type AccessRule = { prefix: string; roles: Role[] | "any" };

/**
 * المسارات المحمية. "any" = أي مستخدم مسجّل الدخول. الإدارة (ADMIN) تدخل كل شيء.
 * أي مسار غير مذكور هنا عام.
 */
export const ACCESS_RULES: AccessRule[] = [
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/apply", roles: "any" },
  { prefix: "/guardian", roles: "any" },
  { prefix: "/players", roles: "any" },
  { prefix: "/notifications", roles: "any" },
  { prefix: "/stats", roles: ["OFFICIAL"] },
  { prefix: "/dev", roles: "any" },
  { prefix: "/register", roles: ["TEAM_MANAGER"] },
  { prefix: "/coach", roles: ["COACH"] },
  { prefix: "/scouts", roles: ["SCOUT"] },
  { prefix: "/api/teams", roles: ["TEAM_MANAGER"] },
  { prefix: "/api/evaluations", roles: ["COACH"] },
  { prefix: "/api/seasons", roles: ["ADMIN"] },
  { prefix: "/api/admin", roles: ["ADMIN"] },
];

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

export function ruleFor(pathname: string): AccessRule | null {
  return ACCESS_RULES.find((r) => matches(pathname, r.prefix)) ?? null;
}

export function roleAllowed(role: Role, allowed: Role[] | "any"): boolean {
  return role === "ADMIN" || allowed === "any" || allowed.includes(role);
}

/** يمنع التحويل لموقع خارجي بعد تسجيل الدخول: يقبل المسارات الداخلية فقط */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}

export const SESSION_COOKIE = "h34_session";
export const SESSION_TTL_MS = 30 * 24 * 3_600_000; // 30 يومًا

/**
 * أول حساب إدارة في الإنتاج: إذا دخل صاحب الرقم المضبوط في INITIAL_ADMIN_PHONE
 * ولا يوجد أي حساب إدارة بعد، يصبح من الإدارة. لا أثر له بعد وجود أول مدير.
 */
export function shouldBootstrapAdmin(configuredPhone: string | null, phone: string, adminCount: number): boolean {
  return !!configuredPhone && configuredPhone === phone && adminCount === 0;
}
