// فحص إعدادات الإنتاج قبل التشغيل (منطق خالص)

export type EnvReport = { errors: string[]; warnings: string[] };

export function checkProductionEnv(env: Record<string, string | undefined>): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const need = (k: string, why: string) => {
    if (!env[k]) errors.push(`${k} مطلوب: ${why}`);
  };

  need("DATABASE_URL", "رابط قاعدة البيانات");
  need("DIRECT_URL", "رابط مباشر لقاعدة البيانات للترحيلات");
  if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32) errors.push("AUTH_SECRET مطلوب وطوله 32 حرفًا على الأقل (openssl rand -base64 48)");
  if (env.AUTH_SECRET === "dev-only-secret-change-me-0123456789abcdef") errors.push("AUTH_SECRET هو سرّ التطوير، أنشئ سرًا جديدًا");
  if (!env.APP_URL) errors.push("APP_URL مطلوب: رابط الموقع، يُستخدم في روابط موافقة أولياء الأمور");
  else if (!env.APP_URL.startsWith("https://")) errors.push("APP_URL لازم يبدأ بـ https://");

  const sms = env.SMS_PROVIDER ?? "console";
  if (sms === "console") {
    if (env.SMS_PREVIEW_MODE === "1") {
      warnings.push("وضع المعاينة: رموز الدخول وروابط الموافقة تظهر في سجل الخادم فقط ولا تصل لأي جوال. للتجربة الشخصية فقط، ولا تسجّل لاعبين حقيقيين");
    } else {
      errors.push("SMS_PROVIDER لازم يكون unifonic أو taqnyat، وإلا لن يستطيع أحد تسجيل الدخول (أو SMS_PREVIEW_MODE=1 للتجربة الشخصية قبل اعتماد المزوّد)");
    }
  }
  else {
    need("SMS_SENDER_ID", "اسم المرسل المعتمد لدى مزوّد الرسائل");
    if (sms === "unifonic") need("UNIFONIC_APP_SID", "مفتاح Unifonic");
    if (sms === "taqnyat") need("TAQNYAT_BEARER_TOKEN", "مفتاح Taqnyat");
  }

  const storage = env.STORAGE_PROVIDER ?? "local";
  if (storage === "s3") {
    for (const k of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) need(k, "للتخزين");
  } else if (env.ALLOW_LOCAL_STORAGE !== "1") {
    warnings.push("STORAGE_PROVIDER ليس s3: رفع رخص المدربين والصور والمقاطع لن يعمل");
  }

  const pay = env.PAYMENT_PROVIDER ?? "dev";
  if (env.SCOUT_SUBSCRIPTIONS !== "off") {
    if (pay !== "moyasar") warnings.push("الاشتراكات مفعّلة بلا بوابة دفع: اضبط PAYMENT_PROVIDER=moyasar، أو SCOUT_SUBSCRIPTIONS=off للدوري التجريبي");
    else {
      need("MOYASAR_SECRET_KEY", "مفتاح Moyasar السري");
      if (!env.MOYASAR_WEBHOOK_SECRET) warnings.push("MOYASAR_WEBHOOK_SECRET غير مضبوط: لن يصل إشعار الدفع إذا أغلق الكشّاف الصفحة قبل العودة");
    }
  }
  return { errors, warnings };
}
