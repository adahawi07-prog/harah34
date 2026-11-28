// الجلسات والصلاحيات (على الخادم فقط)
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role, User } from "@prisma/client";
import { db } from "./db.ts";
import { randomToken, sha256 } from "./secrets.ts";
import { roleAllowed, SESSION_COOKIE, SESSION_TTL_MS } from "./access.ts";

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) {
    super(message);
  }
}

/** المستخدم الحالي من كوكي الجلسة، أو null. محفوظ طوال الطلب الواحد. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  return session.user;
});

/** ينشئ جلسة جديدة ويضعها في كوكي آمن */
export async function startSession(userId: string): Promise<void> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** يحذف الجلسة الحالية من قاعدة البيانات ومن المتصفح */
export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/** لمسارات الـAPI: يتأكد أن المستخدم مسجّل وأن دوره مسموح (الإدارة مسموحة دائمًا) */
export async function requireRole(...roles: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError(401, "سجّل الدخول أولًا");
  if (!roleAllowed(user.role, roles.length ? roles : "any")) {
    throw new AuthError(403, "ليس لديك صلاحية لهذا الإجراء");
  }
  return user;
}

/** للصفحات: يحوّل لتسجيل الدخول أو لصفحة «لا تملك صلاحية» */
export async function requirePageRole(currentPath: string, ...roles: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(currentPath)}`);
  if (!roleAllowed(user.role, roles.length ? roles : "any")) redirect("/forbidden");
  return user;
}

/** عنوان IP للعميل لتحديد المعدل فقط (يُحفظ كبصمة) */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}
