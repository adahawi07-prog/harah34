import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireRole } from "@/lib/auth";
import { teamRegistrationInput, zodMessages } from "@/lib/validation";
import { sendConsentRequests } from "@/lib/consent-service";

/**
 * تسجيل فريق جديد مع لاعبيه. مسؤول الفريق هو المستخدم المسجّل دخوله (جواله موثّق برمز التحقق).
 * الفريق يبدأ بحالة PENDING حتى تعتمده الإدارة، ولا يُفعّل أي لاعب حتى يوافق ولي أمره عبر الرابط المرسل له.
 */
export async function POST(req: Request) {
  let me;
  try {
    me = await requireRole("TEAM_MANAGER");
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ errors: [err.message] }, { status: err.status });
    throw err;
  }
  const body = await req.json().catch(() => null);
  const parsed = teamRegistrationInput.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ errors: zodMessages(parsed.error) }, { status: 400 });
  }
  const t = parsed.data;

  // الموسم المفتوح حاليًا في المنطقة
  const now = new Date();
  const season = await db.season.findFirst({
    where: { region: "جازان", startDate: { lte: now }, endDate: { gte: now } },
    orderBy: { startDate: "desc" },
  });
  if (!season) {
    return NextResponse.json({ errors: ["التسجيل مغلق حاليًا، ما فيه موسم مفتوح"] }, { status: 409 });
  }

  const exists = await db.team.findFirst({
    where: { seasonId: season.id, name: t.name, governorate: t.governorate },
  });
  if (exists) {
    return NextResponse.json({ errors: ["فيه فريق مسجّل بنفس الاسم في هذي المحافظة"] }, { status: 409 });
  }

  const { team, players } = await db.$transaction(async (tx) => {
    if (me.name !== t.managerName) await tx.user.update({ where: { id: me.id }, data: { name: t.managerName } });

    const created = await tx.team.create({
      data: {
        name: t.name,
        governorate: t.governorate,
        neighborhood: t.neighborhood,
        ageGroup: t.ageGroup,
        pitchType: t.pitchType,
        pitchMapUrl: t.pitchMapUrl || null,
        managerId: me.id,
        seasonId: season.id,
      },
    });

    const players = [];
    for (const p of t.players) {
      const player = await tx.player.create({
        data: {
          fullName: p.fullName.replace(/\s+/g, " "),
          birthYear: p.birthYear,
          position: p.position,
          guardianPhone: p.guardianPhone,
          isCaptain: p.isCaptain,
          teamId: created.id,
        },
        select: { id: true, fullName: true, guardianPhone: true },
      });
      players.push(player);
    }
    return { team: created, players };
  });

  const consentSms = await sendConsentRequests(team.name, players);
  return NextResponse.json({ teamId: team.id, teamName: team.name, consentSms }, { status: 201 });
}
