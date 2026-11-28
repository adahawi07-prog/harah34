import { NextResponse } from "next/server";
import { z } from "zod";
import { respondToConsent } from "@/lib/consent-service";

const input = z.object({
  decision: z.enum(["accept", "decline"]),
  media: z.boolean().default(false),
  scoutVisible: z.boolean().default(false),
});

/** رد ولي الأمر على طلب الموافقة. الرابط نفسه هو الإثبات لأنه وصل لجواله. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ errors: ["الطلب غير صحيح"] }, { status: 400 });

  const result = await respondToConsent(token, parsed.data);
  if (!result.ok) return NextResponse.json({ errors: [result.message] }, { status: result.status });
  return NextResponse.json({ saved: true });
}
