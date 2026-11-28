const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

/** يحوّل الأرقام العربية الهندية إلى 0-9 */
export function toLatinDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_INDIC.indexOf(d);
    return String(i >= 0 ? i : PERSIAN.indexOf(d));
  });
}

/**
 * يقبل: 05XXXXXXXX أو 5XXXXXXXX أو +9665XXXXXXXX أو 009665XXXXXXXX (مع مسافات أو شرطات)
 * ويرجع: +9665XXXXXXXX، أو null إذا كان الرقم غير صالح
 */
export function normalizeSaudiPhone(input: string): string | null {
  const digits = toLatinDigits(input).replace(/[\s\-()]/g, "");
  const m = digits.match(/^(?:\+966|00966|966|0)?(5\d{8})$/);
  return m ? `+966${m[1]}` : null;
}

/** للعرض: +966512345678 ← 0512345678 */
export function formatSaudiPhone(e164: string): string {
  return e164.replace(/^\+966/, "0");
}

/** إخفاء الرقم في الواجهات والسجلات: 05XXXXX678 */
export function maskPhone(e164: string): string {
  const local = formatSaudiPhone(e164);
  return local.slice(0, 2) + "X".repeat(Math.max(0, local.length - 5)) + local.slice(-3);
}
