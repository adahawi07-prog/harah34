import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireRole } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { evaluationInput, zodMessages } from "@/lib/validation";

/** حفظ تقييمات المدرب لمباراة. المدرب لا يقيّم إلا مباراة مسندة إليه، والتقييم المكرر يُحدَّث. */
export async function POST(req: Request) {
  try {
    const coach = await requireRole("COACH");

    const parsed = evaluationInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ errors: zodMessages(parsed.error) }, { status: 400 });
    const { matchId, evaluations } = parsed.data;

    const match = await db.match.findUnique({ where: { id: matchId } });
    if (!match) return NextResponse.json({ errors: ["المباراة غير موجودة"] }, { status: 404 });
    if (coach.role !== "ADMIN" && match.coachId !== coach.id) {
      return NextResponse.json({ errors: ["هذي المباراة غير مسندة لك"] }, { status: 403 });
    }
    if (coach.role !== "ADMIN") {
      const profile = await db.coachProfile.findUnique({ where: { userId: coach.id } });
      if (!profile?.verified) {
        return NextResponse.json({ errors: ["حسابك كمدرب لم يُعتمد بعد"] }, { status: 403 });
      }
    }

    // اللاعبون لازم يكونون من فريقي المباراة، ووافق ولي أمرهم على المشاركة
    const allowed = await db.player.findMany({
      where: {
        teamId: { in: [match.homeTeamId, match.awayTeamId] },
        consents: { some: { scope: "PARTICIPATION", revokedAt: null } },
      },
      select: { id: true },
    });
    const allowedIds = new Set(allowed.map((p) => p.id));
    const invalid = evaluations.filter((e) => !allowedIds.has(e.playerId));
    if (invalid.length) {
      return NextResponse.json({ errors: ["فيه لاعب ليس من فريقي المباراة أو لم يوافق ولي أمره بعد"] }, { status: 400 });
    }

    await db.$transaction([
      ...evaluations.map((e) =>
        db.evaluation.upsert({
          where: { matchId_playerId_coachId: { matchId, playerId: e.playerId, coachId: coach.id } },
          update: { technical: e.technical, physical: e.physical, tactical: e.tactical, discipline: e.discipline, notes: e.notes },
          create: { matchId, coachId: coach.id, ...e },
        }),
      ),
      audit(db, coach.id, "evaluation.save", "Match", matchId, {
        evaluations: evaluations.map(({ playerId, technical, physical, tactical, discipline }) => ({ playerId, technical, physical, tactical, discipline })),
      }),
    ]);

    return NextResponse.json({ saved: evaluations.length });
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
}
