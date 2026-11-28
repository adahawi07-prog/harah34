import { NextResponse, type NextRequest } from "next/server";
import { ruleFor, SESSION_COOKIE } from "@/lib/access";

/**
 * خط الدفاع الأول (يعمل قبل كل طلب، بدون قاعدة بيانات):
 * 1) يرفض طلبات التعديل على الـAPI القادمة من موقع آخر (CSRF).
 * 2) يحوّل من لا يملك كوكي جلسة إلى تسجيل الدخول في المسارات المحمية.
 * التحقق الفعلي من الجلسة والدور يتم في كل صفحة ومسار API عبر requireRole / requirePageRole.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin && (!host || new URL(origin).host !== host)) {
      return NextResponse.json({ errors: ["طلب غير مسموح"] }, { status: 403 });
    }
  }

  const rule = ruleFor(pathname);
  if (rule && !req.cookies.has(SESSION_COOKIE)) {
    if (isApi) return NextResponse.json({ errors: ["سجّل الدخول أولًا"] }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
