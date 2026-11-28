import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/lib/auth";
import { completeUpload } from "@/lib/media-service";

/** الخطوة 3: بعد رفع الملف، التحقق منه وتفعيله */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole("COACH");
    const r = await completeUpload(user, (await params).id);
    if (!r.ok) return NextResponse.json({ errors: [r.error] }, { status: r.status });
    return NextResponse.json({ ready: true });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
}
