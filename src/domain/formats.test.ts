import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceFormatMatch,
  computeBattleRoyaleStandings,
  computeNextOccurrenceUtc,
  computeRoundRobinOrSwissStandings,
  generateDoubleEliminationBracket,
  generateGslGroups,
  generateRoundRobinSchedule,
  generateSwissRound,
  getGslGroupQualifiers,
} from './formats';
import {
  createSeedingHistory,
  pushSeedingSnapshot,
  shuffleUnlockedSeeding,
  sortSeedingByPreSeed,
  sortSeedingBySkill,
  undoSeedingAction,
  type SeedingEntry,
} from './seeding';
import type { CompetitionParticipant } from './types';

function mkPlayers(count: number): CompetitionParticipant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Joueur ${i + 1}`,
    skillRating: 1500 - i * 50,
  }));
}

test('seeding : pré-seed (0 ou négatif) prioritaire, verrous préservés et pile undo de 10', () => {
  const entries: SeedingEntry[] = [
    { id: 'a', displayName: 'Alpha', skillRating: 1800, hasPreSeed: false, preSeed: null, locked: false, seed: 1 },
    { id: 'b', displayName: 'Bravo', skillRating: 900, hasPreSeed: true, preSeed: 0, locked: false, seed: 2 },
    { id: 'c', displayName: 'Charlie', skillRating: 1200, hasPreSeed: true, preSeed: -2, locked: true, seed: 3 },
    { id: 'd', displayName: 'Delta', skillRating: 1600, hasPreSeed: false, preSeed: null, locked: false, seed: 4 },
  ];

  // Le verrou sur index 2 (Charlie) doit rester à sa place exacte
  const bySkill = sortSeedingBySkill(entries, 'desc');
  assert.equal(bySkill[2].id, 'c');
  assert.equal(bySkill[0].id, 'a');

  const byPreSeed = sortSeedingByPreSeed(entries, 'asc');
  assert.equal(byPreSeed[2].id, 'c');
  assert.equal(byPreSeed[0].id, 'b'); // preSeed 0 avant Alpha & Delta

  const shuffled = shuffleUnlockedSeeding(entries, () => 0.25);
  assert.equal(shuffled[2].id, 'c');

  // Pile undo limitée à 10 actions
  let hist = createSeedingHistory(entries);
  for (let i = 1; i <= 14; i++) {
    hist = pushSeedingSnapshot(hist, [{ ...entries[0], skillRating: 1000 + i }, ...entries.slice(1)]);
  }
  assert.equal(hist.past.length, 10);
  const undone = undoSeedingAction(hist);
  assert.equal(undone.past.length, 9);
  assert.equal(undone.current[0].skillRating, 1013);
});

test('double élimination : 4 et 5 participants génèrent WB, LB et grande finale', () => {
  const de4 = generateDoubleEliminationBracket(mkPlayers(4), 'competitive');
  assert.ok(de4.some((m) => m.bracketSide === 'winners'));
  assert.ok(de4.some((m) => m.bracketSide === 'losers'));
  assert.ok(de4.some((m) => m.bracketSide === 'grand_final'));

  const wb1 = de4.find((m) => m.id === 'wb-r1-m1')!;
  const after = advanceFormatMatch(de4, wb1.id, wb1.sideA!.id, 2, 0);
  const lb1 = after.find((m) => m.id === 'lb-r1-m1')!;
  assert.equal(lb1.sideA?.id, wb1.sideB!.id);

  const de5 = generateDoubleEliminationBracket(mkPlayers(5), 'competitive');
  assert.ok(de5.filter((m) => m.bracketSide === 'winners').length >= 7);
});

test('toutes rondes : aucun doublon et gère un nombre impair (5)', () => {
  const players = mkPlayers(5);
  const schedule = generateRoundRobinSchedule(players);
  assert.equal(schedule.length, 10); // C(5,2) = 10
  const pairs = new Set(schedule.map((m) => [m.sideA!.id, m.sideB!.id].sort().join('::')));
  assert.equal(pairs.size, 10);
});

test('suisse : pas de revanche au tour 2 et départage Buchholz / Sonneborn-Berger', () => {
  const players = mkPlayers(4);
  const r1 = generateSwissRound(players, [], 1);
  assert.equal(r1.length, 2);

  let state = r1;
  state = advanceFormatMatch(state, r1[0].id, r1[0].sideA!.id, 2, 0);
  state = advanceFormatMatch(state, r1[1].id, r1[1].sideA!.id, 2, 1);

  const r2 = generateSwissRound(players, state, 2);
  assert.equal(r2.length, 2);
  const r1Pairs = new Set(r1.map((m) => [m.sideA!.id, m.sideB!.id].sort().join('::')));
  for (const m of r2) {
    assert.equal(r1Pairs.has([m.sideA!.id, m.sideB!.id].sort().join('::')), false);
  }

  const standings = computeRoundRobinOrSwissStandings(players, state);
  assert.equal(standings[0].score, 1);
  assert.equal(standings[1].score, 1);
  assert.ok(standings.every((s) => typeof s.buchholz === 'number' && typeof s.sonnebornBerger === 'number'));
});

test('GSL : groupe de 4 qualifie 1er (match des vainqueurs) et 2e (décisif)', () => {
  let gsl = generateGslGroups(mkPlayers(4));
  assert.equal(gsl.length, 5);
  const m1 = gsl.find((m) => m.id === 'g1-m1')!;
  const m2 = gsl.find((m) => m.id === 'g1-m2')!;
  gsl = advanceFormatMatch(gsl, m1.id, m1.sideA!.id, 1, 0);
  gsl = advanceFormatMatch(gsl, m2.id, m2.sideA!.id, 1, 0);
  const w = gsl.find((m) => m.id === 'g1-winners')!;
  const e = gsl.find((m) => m.id === 'g1-elim')!;
  gsl = advanceFormatMatch(gsl, w.id, w.sideA!.id, 1, 0);
  gsl = advanceFormatMatch(gsl, e.id, e.sideA!.id, 1, 0);
  const d = gsl.find((m) => m.id === 'g1-decider')!;
  gsl = advanceFormatMatch(gsl, d.id, d.sideB!.id, 0, 2);

  const qual = getGslGroupQualifiers(gsl);
  assert.equal(qual.first?.id, w.sideA!.id);
  assert.equal(qual.second?.id, d.sideB!.id);
});

test('Battle Royale : points classement + kills et récurrence UTC', () => {
  const table = computeBattleRoyaleStandings(
    [
      { participantId: 'p1', displayName: 'Alpha', placement: 1, kills: 3 },
      { participantId: 'p2', displayName: 'Bravo', placement: 2, kills: 8 },
    ],
    [12, 9, 8],
    1,
  );
  assert.equal(table[0].participantId, 'p2'); // 9 + 8 = 17 > 12 + 3 = 15
  assert.equal(table[0].totalPoints, 17);

  const base = new Date('2026-12-27T18:00:00Z');
  assert.equal(computeNextOccurrenceUtc(base, 'daily').toISOString(), '2026-12-28T18:00:00.000Z');
  assert.equal(computeNextOccurrenceUtc(base, 'weekly').toISOString(), '2027-01-03T18:00:00.000Z');
});
