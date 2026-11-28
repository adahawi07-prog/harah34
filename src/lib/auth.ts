import type { Role, User } from "@prisma/client";
import { db } from "./db.ts";

/**
 * مؤقت للتطوير فقط: يرجع مستخدمًا حسب DEV_USER_ROLE و DEV_USER_PHONE في .env
 * المرحلة 1 في docs/ROADMAP.md: استبدله بتسجيل دخول بالجوال (OTP) وجلسات آمنة.
 */
export async function getCurrentUser(): Promise<User | null> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("تسجيل الدخول غير مُنفّذ بعد — راجع المرحلة 1 في ROADMAP");
  }
  const phone = process.env.DEV_USER_PHONE ?? "+966500000000";
  const role = (process.env.DEV_USER_ROLE ?? "ADMIN") as Role;
  return db.user.upsert({
    where: { phone },
    update: { role },
    create: { phone, role, name: "مستخدم تجريبي" },
  });
}

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) {
    super(message);
  }
}

/** يتأكد أن المستخدم مسجّل وأن دوره ضمن الأدوار المسموحة */
export async function requireRole(...roles: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError(401, "سجّل الدخول أولًا");
  if (roles.length && !roles.includes(user.role) && user.role !== "ADMIN") {
    throw new AuthError(403, "ليس لديك صلاحية لهذا الإجراء");
  }
  return user;
}
