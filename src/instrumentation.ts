// يعمل مرة عند تشغيل الخادم: يوقف التشغيل في الإنتاج إذا كانت الإعدادات الأساسية ناقصة، برسالة واضحة
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { checkProductionEnv } = await import("./lib/env-check");
  const { errors, warnings } = checkProductionEnv(process.env);
  for (const w of warnings) console.warn(`[إعدادات] تنبيه: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`[إعدادات] خطأ: ${e}`);
    throw new Error(`إعدادات الإنتاج ناقصة (${errors.length}). راجع docs/DEPLOY.md`);
  }
}
