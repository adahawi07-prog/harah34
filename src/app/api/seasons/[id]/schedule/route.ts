import { NextResponse } from "next/server";
import { AuthError, requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { generateSeasonSchedule } from "@/lib/schedule-service";

/** توليد قرعة دوري الحارة لموسم (الإدارة فقط). نفس ما يفعله زر «توليد القرعة» في لوحة الإدارة. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole("ADMIN");
    const { id: seasonId } = await params;
    const result = await generateSeasonSchedule(seasonId);
    await audit(db, admin.id, "season.schedule", "Season", seasonId, result);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
}
