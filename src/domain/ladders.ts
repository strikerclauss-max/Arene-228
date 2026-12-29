export const INITIAL_LADDER_ELO = 1000;
export const DEFAULT_LADDER_K = 32;

export interface LadderEntry {
  id: string;
  ladderId: string;
  userId: string;
  displayName: string;
  elo: number;
  wins: number;
  losses: number;
  streak: number;
  season: string;
  peakElo: number;
  updatedAt?: Date;
}

export interface LadderEloResult {
  newRatingA: number;
  newRatingB: number;
  deltaA: number;
  deltaB: number;
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function computeEloMatch(
  ratingA: number,
  ratingB: number,
  winner: 'A' | 'B' | 'draw',
  kFactor: number = DEFAULT_LADDER_K,
): LadderEloResult {
  const safeK = Math.max(4, Math.min(64, Math.round(kFactor)));
  const expA = expectedScore(ratingA, ratingB);
  const expB = 1 - expA;
  const actualA = winner === 'A' ? 1 : winner === 'B' ? 0 : 0.5;
  const actualB = 1 - actualA;

  const deltaA = Math.round(safeK * (actualA - expA));
  const deltaB = Math.round(safeK * (actualB - expB));
  const newRatingA = Math.max(100, ratingA + deltaA);
  const newRatingB = Math.max(100, ratingB + deltaB);

  return {
    newRatingA,
    newRatingB,
    deltaA: newRatingA - ratingA,
    deltaB: newRatingB - ratingB,
  };
}

export function sortLadderEntries(entries: readonly LadderEntry[]): LadderEntry[] {
  return [...entries].sort((a, b) => {
    if (b.elo !== a.elo) return b.elo - a.elo;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.displayName.localeCompare(b.displayName);
  });
}

export function suggestCloseOpponents(
  entries: readonly LadderEntry[],
  playerId: string,
  maxSuggestions = 3,
): LadderEntry[] {
  const me = entries.find((e) => e.id === playerId || e.userId === playerId);
  if (!me) return [];
  return entries
    .filter((e) => e.id !== me.id)
    .sort((a, b) => Math.abs(a.elo - me.elo) - Math.abs(b.elo - me.elo))
    .slice(0, maxSuggestions);
}

export function prepareSeasonResetEntries(
  entries: readonly LadderEntry[],
  nextSeason: string,
  initialElo: number = INITIAL_LADDER_ELO,
): LadderEntry[] {
  return entries.map((e) => ({
    ...e,
    elo: initialElo,
    wins: 0,
    losses: 0,
    streak: 0,
    peakElo: initialElo,
    season: nextSeason.trim().slice(0, 40),
  }));
}
