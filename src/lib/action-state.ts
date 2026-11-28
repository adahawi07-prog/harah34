// نتيجة Server Action تظهر تحت النموذج
import { ZodError } from "zod";
import { AuthError } from "./auth.ts";

export type ActionState = { ok?: string; error?: string } | null;


/** يحوّل أخطاء الصلاحية والتحقق إلى رسالة للمستخدم بدل صفحة خطأ */
export async function runAction(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AuthError) return { error: err.message };
    if (err instanceof ZodError) return { error: [...new Set(err.issues.map((i) => i.message))].join("، ") };
    throw err;
  }
}
