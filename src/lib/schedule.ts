export interface Fixture {
  round: number;
  homeTeamId: string;
  awayTeamId: string;
}

/**
 * قرعة دوري من دور واحد (طريقة الدائرة).
 * كل فريق يقابل كل فريق مرة واحدة. مع عدد فردي من الفرق، فريق يرتاح كل جولة.
 */
export function roundRobin(teamIds: string[]): Fixture[] {
  if (new Set(teamIds).size !== teamIds.length) {
    throw new Error("قائمة الفرق فيها تكرار");
  }
  if (teamIds.length < 2) return [];

  const BYE = "__BYE__";
  const teams = teamIds.length % 2 === 0 ? [...teamIds] : [...teamIds, BYE];
  const n = teams.length;
  const fixtures: Fixture[] = [];

  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = teams[i];
      const b = teams[n - 1 - i];
      if (a === BYE || b === BYE) continue;
      // تبديل الأرض بالتناوب حتى لا يلعب الفريق الأول دائمًا على أرضه
      const swap = (r + i) % 2 === 1;
      fixtures.push({ round: r + 1, homeTeamId: swap ? b : a, awayTeamId: swap ? a : b });
    }
    // تدوير كل الفرق ما عدا الأول
    const last = teams.pop()!;
    teams.splice(1, 0, last);
  }
  return fixtures;
}
