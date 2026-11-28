import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeSaudiPhone } from "@/lib/phone";
import { clientIp } from "@/lib/auth";
import { requestOtp } from "@/lib/otp-service";

const input = z.object({ phone: z.string() });

/** يرسل رمز تحقق برسالة نصية. الرد واحد سواء كان الرقم مسجّلًا أو لا. */
export async function POST(req: Request) {
  const parsed = input.safeParse(await req.json().catch(() => null));
  const phone = parsed.success ? normalizeSaudiPhone(parsed.data.phone) : null;
  if (!phone) return NextResponse.json({ errors: ["اكتب الرقم بصيغة 05XXXXXXXX"] }, { status: 400 });

  const result = await requestOtp(phone, clientIp(req));
  if (!result.ok) {
    return NextResponse.json(
      { errors: [result.message], retryAfterSec: result.retryAfterSec },
      { status: result.status, headers: result.retryAfterSec ? { "Retry-After": String(result.retryAfterSec) } : {} },
    );
  }
  return NextResponse.json({ sent: true });
}
