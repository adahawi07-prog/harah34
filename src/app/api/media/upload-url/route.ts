import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireRole } from "@/lib/auth";
import { requestUpload } from "@/lib/media-service";

const input = z.object({
  playerId: z.string().min(1),
  matchId: z.string().min(1, "اختر المباراة"),
  contentType: z.string(),
  size: z.number(),
  caption: z.string().trim().max(140).optional(),
});

/** الخطوة 1: حجز مكان الملف وإرجاع رابط رفع مؤقت */
export async function POST(req: Request) {
  try {
    const user = await requireRole("COACH");
    const parsed = input.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ errors: [parsed.error.issues[0].message] }, { status: 400 });
    const r = await requestUpload(user, parsed.data);
    if (!r.ok) return NextResponse.json({ errors: [r.error] }, { status: r.status });
    return NextResponse.json({ mediaId: r.mediaId, uploadUrl: r.uploadUrl, headers: r.headers });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
}
