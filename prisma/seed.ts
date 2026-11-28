// بيانات أولية للتطوير: موسم جازان التجريبي، إدارة 0500000000، مدرب معتمد 0500000001، كشّاف معتمد 0500000002، 4 فرق في صبيا، قرعة ونتائج وتقييمات
import { PrismaClient, type AgeGroup, type Position } from "@prisma/client";
import { roundRobin } from "../src/lib/schedule.ts";

const db = new PrismaClient();

const positions: Position[] = ["GOALKEEPER", "DEFENDER", "DEFENDER", "FULLBACK", "MIDFIELDER", "MIDFIELDER", "WINGER", "FORWARD"];
const firstNames = ["أحمد", "محمد", "عبدالله", "فهد", "سالم", "خالد", "علي", "يوسف", "حسن", "عمر"];
const lastNames = ["الحازمي", "العقيلي", "المدخلي", "النعمي", "الحربي", "الشهري", "القحطاني", "الزهراني"];

async function main() {
  const year = new Date().getFullYear();
  const season = await db.season.upsert({
    where: { id: "season-jazan-pilot" },
    update: {},
    create: {
      id: "season-jazan-pilot",
      name: "دوري جازان التجريبي",
      region: "جازان",
      startDate: new Date(`${year}-01-01`),
      endDate: new Date(`${year + 1}-12-31`),
    },
  });

  await db.user.upsert({
    where: { phone: "+966500000000" },
    update: { role: "ADMIN" },
    create: { phone: "+966500000000", name: "الإدارة", role: "ADMIN" },
  });

  const coach = await db.user.upsert({
    where: { phone: "+966500000001" },
    update: {},
    create: {
      phone: "+966500000001",
      name: "مدرب تجريبي",
      role: "COACH",
      coachProfile: { create: { licenseLevel: "C", licenseNumber: "SAFF-C-0001", verified: true, verifiedAt: new Date() } },
    },
  });

  await db.user.upsert({
    where: { phone: "+966500000002" },
    update: {},
    create: {
      phone: "+966500000002",
      name: "كشّاف تجريبي",
      role: "SCOUT",
      scoutProfile: { create: { organization: "أكاديمية تجريبية", verified: true } },
    },
  });

  const ageGroup: AgeGroup = "U2009_2011";
  const teamNames = ["نجوم الحارة", "صقور صبيا", "شباب الوادي", "أبطال الحي"];
  const teamIds: string[] = [];

  for (const [ti, name] of teamNames.entries()) {
    const manager = await db.user.upsert({
      where: { phone: `+96650000010${ti}` },
      update: {},
      create: { phone: `+96650000010${ti}`, name: `مسؤول ${name}`, role: "TEAM_MANAGER" },
    });
    const team = await db.team.upsert({
      where: { seasonId_name_governorate: { seasonId: season.id, name, governorate: "صبيا" } },
      update: {},
      create: {
        name,
        governorate: "صبيا",
        neighborhood: `حي ${ti + 1}`,
        ageGroup,
        pitchType: ti % 2 ? "DIRT" : "GRASS",
        status: "APPROVED",
        managerId: manager.id,
        seasonId: season.id,
      },
    });
    teamIds.push(team.id);

    const count = await db.player.count({ where: { teamId: team.id } });
    if (count === 0) {
      for (let i = 0; i < 8; i++) {
        const phone = `+9665${String(10000000 + ti * 100 + i)}`;
        const player = await db.player.create({
          data: {
            fullName: `${firstNames[(i + ti) % firstNames.length]} ${firstNames[(i + 3) % firstNames.length]} ${lastNames[(i + ti) % lastNames.length]}`,
            birthYear: 2009 + (i % 3),
            position: positions[i],
            guardianPhone: phone,
            isCaptain: i === 4,
            teamId: team.id,
          },
        });
        await db.guardianConsent.createMany({
          data: [
            { playerId: player.id, scope: "PARTICIPATION", guardianPhone: phone },
            { playerId: player.id, scope: "SCOUT_VISIBLE", guardianPhone: phone },
          ],
        });
      }
    }
  }

  if ((await db.match.count({ where: { seasonId: season.id } })) === 0) {
    const fixtures = roundRobin(teamIds);
    for (const [i, f] of fixtures.entries()) {
      const finished = f.round === 1;
      const match = await db.match.create({
        data: {
          ...f,
          seasonId: season.id,
          governorate: "صبيا",
          ageGroup,
          coachId: coach.id,
          status: finished ? "FINISHED" : "SCHEDULED",
          homeScore: finished ? (i + 2) % 4 : null,
          awayScore: finished ? i % 3 : null,
        },
      });
      if (finished) {
        const players = await db.player.findMany({ where: { teamId: { in: [f.homeTeamId, f.awayTeamId] } } });
        await db.evaluation.createMany({
          data: players.map((p, k) => ({
            matchId: match.id,
            playerId: p.id,
            coachId: coach.id,
            technical: 5 + (k % 5),
            physical: 4 + (k % 6),
            tactical: 5 + (k % 4),
            discipline: 6 + (k % 4),
          })),
        });
      }
    }
  }

  console.log("تم تجهيز البيانات التجريبية");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
