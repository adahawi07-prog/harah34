import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { teamRegistrationInput, zodMessages } from "@/lib/validation";

/** تسجيل فريق جديد مع لاعبيه وموافقة المشاركة. الفريق يبدأ بحالة PENDING حتى تعتمده الإدارة. */
export async function POST(req: Request) {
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

  const team = await db.$transaction(async (tx) => {
    const manager = await tx.user.upsert({
      where: { phone: t.managerPhone },
      update: {},
      create: { phone: t.managerPhone, name: t.managerName, role: "TEAM_MANAGER" },
    });

    const created = await tx.team.create({
      data: {
        name: t.name,
        governorate: t.governorate,
        neighborhood: t.neighborhood,
        ageGroup: t.ageGroup,
        pitchType: t.pitchType,
        pitchMapUrl: t.pitchMapUrl || null,
        managerId: manager.id,
        seasonId: season.id,
      },
    });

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
      });
      // إقرار مسؤول الفريق مبدئي فقط؛ موافقة ولي الأمر الفعلية تُطلب برسالة (المرحلة 1)
      await tx.guardianConsent.create({
        data: { playerId: player.id, scope: "PARTICIPATION", guardianPhone: p.guardianPhone },
      });
    }
    return created;
  });

  return NextResponse.json({ teamId: team.id, teamName: team.name }, { status: 201 });
}
