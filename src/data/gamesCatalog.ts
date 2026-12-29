export interface CatalogGame {
  id: string;
  name: string;
  shortCode: string;
  defaultTeamSizes: number[];
}

export const GAMES_CATALOG: readonly CatalogGame[] = [
  { id: 'efootball', name: 'eFootball', shortCode: 'EFT', defaultTeamSizes: [1, 2, 3] },
  { id: 'ea-fc', name: 'EA Sports FC', shortCode: 'EFC', defaultTeamSizes: [1, 2] },
  { id: 'street-fighter-6', name: 'Street Fighter 6', shortCode: 'SF6', defaultTeamSizes: [1] },
  { id: 'tekken-8', name: 'Tekken 8', shortCode: 'TK8', defaultTeamSizes: [1] },
  { id: 'mortal-kombat-1', name: 'Mortal Kombat 1', shortCode: 'MK1', defaultTeamSizes: [1] },
  { id: 'free-fire', name: 'Free Fire', shortCode: 'FFR', defaultTeamSizes: [1, 2, 4] },
  { id: 'cod-mobile', name: 'Call of Duty Mobile', shortCode: 'COD', defaultTeamSizes: [1, 2, 5] },
  { id: 'rocket-league', name: 'Rocket League', shortCode: 'RKL', defaultTeamSizes: [1, 2, 3] },
  { id: 'valorant', name: 'Valorant', shortCode: 'VAL', defaultTeamSizes: [5] },
  { id: 'league-of-legends', name: 'League of Legends', shortCode: 'LOL', defaultTeamSizes: [5] },
  { id: 'smash-ultimate', name: 'Super Smash Bros. Ultimate', shortCode: 'SSB', defaultTeamSizes: [1, 2] },
];

export function getGameById(gameId: string): CatalogGame | undefined {
  return GAMES_CATALOG.find((g) => g.id === gameId);
}
