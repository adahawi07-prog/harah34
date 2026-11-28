export interface MatchResult {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
}

export interface StandingRow {
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

export const POINTS = { win: 3, draw: 1, loss: 0 } as const;

/**
 * جدول الترتيب: الفوز 3، التعادل 1، الخسارة 0.
 * الترتيب عند التساوي: النقاط ← فارق الأهداف ← الأهداف المسجلة ← الاسم أبجديًا.
 */
export function computeStandings(
  teams: { id: string; name: string }[],
  results: MatchResult[],
): StandingRow[] {
  const table = new Map<string, StandingRow>(
    teams.map((t) => [
      t.id,
      { teamId: t.id, teamName: t.name, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0 },
    ]),
  );

  for (const m of results) {
    const home = table.get(m.homeTeamId);
    const away = table.get(m.awayTeamId);
    if (!home || !away) continue; // مباراة لفريق خارج المجموعة

    home.played++;
    away.played++;
    home.goalsFor += m.homeScore;
    home.goalsAgainst += m.awayScore;
    away.goalsFor += m.awayScore;
    away.goalsAgainst += m.homeScore;

    if (m.homeScore > m.awayScore) {
      home.won++; away.lost++;
      home.points += POINTS.win;
    } else if (m.homeScore < m.awayScore) {
      away.won++; home.lost++;
      away.points += POINTS.win;
    } else {
      home.drawn++; away.drawn++;
      home.points += POINTS.draw;
      away.points += POINTS.draw;
    }
  }

  const rows = [...table.values()].map((r) => ({ ...r, goalDiff: r.goalsFor - r.goalsAgainst }));
  return rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.goalDiff - a.goalDiff ||
      b.goalsFor - a.goalsFor ||
      a.teamName.localeCompare(b.teamName, "ar"),
  );
}
