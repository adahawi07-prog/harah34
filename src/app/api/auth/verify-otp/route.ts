import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeSaudiPhone } from "@/lib/phone";
import { normalizeOtpInput } from "@/lib/otp";
import { verifyOtp } from "@/lib/otp-service";
import { startSession } from "@/lib/auth";

const input = z.object({ phone: z.string(), code: z.string() });

/** يتحقق من الرمز ويفتح جلسة */
export async function POST(req: Request) {
  const parsed = input.safeParse(await req.json().catch(() => null));
  const phone = parsed.success ? normalizeSaudiPhone(parsed.data.phone) : null;
  const code = parsed.success ? normalizeOtpInput(parsed.data.code) : null;
  if (!phone || !code) return NextResponse.json({ errors: ["اكتب الرمز المكون من 6 أرقام"] }, { status: 400 });

  const result = await verifyOtp(phone, code);
  if (!result.ok) return NextResponse.json({ errors: [result.message] }, { status: 400 });

  await startSession(result.user.id);
  return NextResponse.json({ role: result.user.role, needsName: !result.user.name });
}
