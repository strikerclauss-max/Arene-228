import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LADDER_K,
  INITIAL_LADDER_ELO,
  computeEloMatch,
  prepareSeasonResetEntries,
  sortLadderEntries,
  suggestCloseOpponents,
  type LadderEntry,
} from './ladders';
import {
  computeSpaceStats,
  isSafeSponsorUrl,
  parseSponsorLine,
  serializeSponsorLine,
} from './stats';
import type { ParticipantDoc, PersistedMatchDoc, TournamentDoc } from './types';

test('computeEloMatch ajuste correctement les ratings (somme nulle sur K=32)', () => {
  const even = computeEloMatch(INITIAL_LADDER_ELO, INITIAL_LADDER_ELO, 'A', DEFAULT_LADDER_K);
  assert.equal(even.deltaA, 16);
  assert.equal(even.deltaB, -16);
  assert.equal(even.newRatingA, 1016);
  assert.equal(even.newRatingB, 984);

  const upset = computeEloMatch(900, 1200, 'A', DEFAULT_LADDER_K);
  assert.ok(upset.deltaA > 20);
  assert.equal(upset.deltaA + upset.deltaB, 0);

  const floor = computeEloMatch(105, 1400, 'B', 64);
  assert.ok(floor.newRatingA >= 100);
});

test('classement ladder : tri, adversaires proches et remise à zéro de saison', () => {
  const entries: LadderEntry[] = [
    { id: '1', ladderId: 'l1', userId: 'u1', displayName: 'A', elo: 1000, wins: 2, losses: 1, streak: 1, season: 'S1', peakElo: 1020 },
    { id: '2', ladderId: 'l1', userId: 'u2', displayName: 'B', elo: 1030, wins: 4, losses: 0, streak: 4, season: 'S1', peakElo: 1030 },
    { id: '3', ladderId: 'l1', userId: 'u3', displayName: 'C', elo: 1200, wins: 6, losses: 1, streak: 2, season: 'S1', peakElo: 1210 },
  ];
  const sorted = sortLadderEntries(entries);
  assert.deepEqual(sorted.map((e) => e.id), ['3', '2', '1']);

  const close = suggestCloseOpponents(entries, '1', 2);
  assert.deepEqual(close.map((e) => e.id), ['2', '3']);

  const reset = prepareSeasonResetEntries(entries, 'S2', 1000);
  assert.ok(reset.every((e) => e.elo === 1000 && e.wins === 0 && e.losses === 0 && e.season === 'S2'));
});

test('sponsors : validation https:// et sérialisation sûre', () => {
  assert.equal(isSafeSponsorUrl('https://exemple.tg'), true);
  assert.equal(isSafeSponsorUrl('http://exemple.tg'), false);
  assert.equal(isSafeSponsorUrl('javascript:alert(1)'), false);

  const line = serializeSponsorLine({
    name: 'Partenaire | Local',
    websiteUrl: 'https://partenaire.tg',
    tagline: 'Fibre optique',
  });
  const parsed = parseSponsorLine(line);
  assert.equal(parsed?.name, 'Partenaire   Local');
  assert.equal(parsed?.websiteUrl, 'https://partenaire.tg');
  assert.equal(parsed?.tagline, 'Fibre optique');

  assert.equal(parseSponsorLine('Bad|http://insecure.tg|Desc'), null);
});

test('computeSpaceStats agrège inscriptions, taux de check-in, forfaits, litiges et joueurs récurrents', () => {
  const tournaments: TournamentDoc[] = [
    {
      id: 't1', spaceId: 's1', gameId: 'efootball', ownerId: 'o1', name: 'Coupe 1',
      teamSize: 1, format: 'single_elim', status: 'completed', visibility: 'public',
      minParticipants: 2, maxParticipants: 16, hasThirdPlace: false, allowSubstitutes: false,
      allowCoaches: false, captainConfirms: true, publicChat: true, prizeText: '',
      checkInMinutesBefore: 30, lobbyTimeoutMinutes: 10, gameTimeoutMinutes: 10,
      autoRun: false, autoStartMatches: false, startsAtUtc: new Date(),
    },
    {
      id: 't2', spaceId: 's1', gameId: 'efootball', ownerId: 'o1', name: 'Coupe 2',
      teamSize: 1, format: 'swiss', status: 'running', visibility: 'public',
      minParticipants: 2, maxParticipants: 16, hasThirdPlace: false, allowSubstitutes: false,
      allowCoaches: false, captainConfirms: true, publicChat: true, prizeText: '',
      checkInMinutesBefore: 30, lobbyTimeoutMinutes: 10, gameTimeoutMinutes: 10,
      autoRun: false, autoStartMatches: false, startsAtUtc: new Date(),
    },
  ];
  const participants: ParticipantDoc[][] = [
    [
      { id: 'p1', tournamentId: 't1', userId: 'u1', displayName: 'J1', status: 'checked_in', hasPreSeed: false, locked: false, skillRating: 1000 },
      { id: 'p2', tournamentId: 't1', userId: 'u2', displayName: 'J2', status: 'registered', hasPreSeed: false, locked: false, skillRating: 1000 },
      { id: 'p3', tournamentId: 't1', userId: 'u3', displayName: 'J3', status: 'withdrawn', hasPreSeed: false, locked: false, skillRating: 1000 },
    ],
    [
      { id: 'p4', tournamentId: 't2', userId: 'u1', displayName: 'J1', status: 'checked_in', hasPreSeed: false, locked: false, skillRating: 1000 },
      { id: 'p5', tournamentId: 't2', userId: 'u4', displayName: 'J4', status: 'checked_in', hasPreSeed: false, locked: false, skillRating: 1000 },
    ],
  ];
  const matches: PersistedMatchDoc[][] = [
    [
      { id: 'm1', tournamentId: 't1', stageId: 'main', round: 1, position: 0, bestOf: 1, state: 'completed', scoreA: 1, scoreB: 0, isBye: false, forfeitWinnerId: 'p1' },
    ],
    [
      { id: 'm2', tournamentId: 't2', stageId: 'main', round: 1, position: 0, bestOf: 1, state: 'dispute', scoreA: 0, scoreB: 0, isBye: false },
    ],
  ];

  const stats = computeSpaceStats(tournaments, participants, matches);
  assert.equal(stats.totalTournaments, 2);
  assert.equal(stats.completedTournaments, 1);
  assert.equal(stats.totalRegistrations, 4);
  assert.equal(stats.checkedInCount, 3);
  assert.equal(stats.checkInRatePercent, 75);
  assert.equal(stats.forfeitCount, 1);
  assert.equal(stats.disputeCount, 1);
  assert.equal(stats.uniquePlayersCount, 3);
  assert.equal(stats.returningPlayersCount, 1);
});
