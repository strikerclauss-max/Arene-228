import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceDemoBracketMatch,
  generateSingleEliminationBracket,
  reconcileMatchReports,
  resolveMatchCheckIn,
  sortParticipantsForSeeding,
} from './competition';
import { validateProfileInput } from './validation';
import { formatFcfa } from './currency';
import type { CompetitionParticipant } from './types';

function makeParticipants(count: number): CompetitionParticipant[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    name: `Équipe ${idx + 1}`,
    skillRating: 1500 - idx * 20,
  }));
}

test('pre-seed passe toujours avant les participants sans pre-seed (même 0 ou négatif)', () => {
  const input: CompetitionParticipant[] = [
    { id: 'high-elo', name: 'Elo élevé sans pré-seed', skillRating: 2400 },
    { id: 'zero', name: 'Pré-seed zéro', skillRating: 900, preSeed: 0 },
    { id: 'neg', name: 'Pré-seed négatif', skillRating: 800, preSeed: -2 },
    { id: 'pos', name: 'Pré-seed positif', skillRating: 1000, preSeed: 3 },
  ];

  const seeded = sortParticipantsForSeeding(input);
  assert.deepEqual(
    seeded.map((p) => p.id),
    ['neg', 'zero', 'pos', 'high-elo'],
  );
  assert.equal(seeded[0].seed, 1);
  assert.equal(seeded[3].hasPreSeed, false);
});

test('génération élimination directe pour 2 participants', () => {
  const bracket = generateSingleEliminationBracket(makeParticipants(2), 'competitive');
  assert.equal(bracket.length, 1);
  assert.equal(bracket[0].state, 'ready');
  assert.equal(bracket[0].sideA?.id, 'p-1');
  assert.equal(bracket[0].sideB?.id, 'p-2');
});

test('génération élimination directe impaire (5 participants) avec 3 exemptions aux meilleures têtes', () => {
  const bracket = generateSingleEliminationBracket(makeParticipants(5), 'competitive');
  const round1 = bracket.filter((m) => m.round === 1);
  const round2 = bracket.filter((m) => m.round === 2);
  const round3 = bracket.filter((m) => m.round === 3);

  assert.equal(round1.length, 4);
  assert.equal(round2.length, 2);
  assert.equal(round3.length, 1);

  const byes = round1.filter((m) => m.isBye);
  assert.equal(byes.length, 3);

  const byeWinners = byes.map((m) => m.winnerId).sort();
  assert.deepEqual(byeWinners, ['p-1', 'p-2', 'p-3']);
});

test('génération élimination directe pour 8 participants (compétitif vs direct)', () => {
  const comp = generateSingleEliminationBracket(makeParticipants(8), 'competitive');
  const r1Comp = comp.filter((m) => m.round === 1);
  assert.equal(r1Comp.length, 4);
  assert.equal(r1Comp[0].sideA?.seed, 1);
  assert.equal(r1Comp[0].sideB?.seed, 8);
  assert.equal(r1Comp[1].sideA?.seed, 4);
  assert.equal(r1Comp[1].sideB?.seed, 5);
  assert.equal(r1Comp[2].sideA?.seed, 2);
  assert.equal(r1Comp[2].sideB?.seed, 7);
  assert.equal(r1Comp[3].sideA?.seed, 3);
  assert.equal(r1Comp[3].sideB?.seed, 6);

  const direct = generateSingleEliminationBracket(makeParticipants(8), 'direct');
  const r1Direct = direct.filter((m) => m.round === 1);
  assert.equal(r1Direct[0].sideA?.seed, 1);
  assert.equal(r1Direct[0].sideB?.seed, 2);
  assert.equal(r1Direct[1].sideA?.seed, 3);
  assert.equal(r1Direct[1].sideB?.seed, 4);
});

test('génération élimination directe pour 33 participants (tableau 64, 31 exemptions)', () => {
  const bracket = generateSingleEliminationBracket(makeParticipants(33), 'competitive');
  const round1 = bracket.filter((m) => m.round === 1);
  const finalMatch = bracket.filter((m) => m.round === 6);

  assert.equal(round1.length, 32);
  assert.equal(finalMatch.length, 1);

  const byes = round1.filter((m) => m.isBye);
  assert.equal(byes.length, 31);

  // Vérifie que la tête de série 32 affronte la tête 33 au tour 1
  const realMatch = round1.find((m) => !m.isBye);
  assert.ok(realMatch);
  assert.deepEqual(
    [realMatch.sideA?.seed, realMatch.sideB?.seed].sort((a, b) => (a ?? 0) - (b ?? 0)),
    [32, 33],
  );
});

test('double absence exige une intervention administrative', () => {
  assert.equal(resolveMatchCheckIn(true, true).status, 'ready');
  const forfeitB = resolveMatchCheckIn(true, false);
  assert.equal(forfeitB.status, 'forfeit');
  if (forfeitB.status === 'forfeit') {
    assert.equal(forfeitB.winnerSide, 'A');
  }
  const bothAbsent = resolveMatchCheckIn(false, false);
  assert.equal(bothAbsent.status, 'admin_needed');
});

test('déclarations identiques validées immédiatement, contradictoires passent en litige', () => {
  const validated = reconcileMatchReports(
    { authorId: 'u1', side: 'A', scoreA: 2, scoreB: 1, claimedWinnerId: 'teamA' },
    { authorId: 'u2', side: 'B', scoreA: 2, scoreB: 1, claimedWinnerId: 'teamA' },
  );
  assert.equal(validated.status, 'validated');

  const pending = reconcileMatchReports(
    { authorId: 'u1', side: 'A', scoreA: 2, scoreB: 0, claimedWinnerId: 'teamA' },
    null,
  );
  assert.equal(pending.status, 'awaiting_opponent');

  const dispute = reconcileMatchReports(
    { authorId: 'u1', side: 'A', scoreA: 2, scoreB: 1, claimedWinnerId: 'teamA' },
    { authorId: 'u2', side: 'B', scoreA: 1, scoreB: 2, claimedWinnerId: 'teamB' },
  );
  assert.equal(dispute.status, 'dispute');
});

test('avancer un vainqueur met à jour le tour suivant et nettoie si modifié', () => {
  const base = generateSingleEliminationBracket(makeParticipants(4), 'competitive');
  const step1 = advanceDemoBracketMatch(base, 'r1-m1', 'p-1');
  const final1 = step1.find((m) => m.id === 'r2-m1');
  assert.equal(final1?.sideA?.id, 'p-1');

  const step2 = advanceDemoBracketMatch(step1, 'r1-m2', 'p-2');
  const step3 = advanceDemoBracketMatch(step2, 'r2-m1', 'p-1');
  assert.equal(step3.find((m) => m.id === 'r2-m1')?.winnerId, 'p-1');

  // Changement du vainqueur du match r1-m1 => la finale doit se réinitialiser
  const changed = advanceDemoBracketMatch(step3, 'r1-m1', 'p-4');
  const finalAfter = changed.find((m) => m.id === 'r2-m1');
  assert.equal(finalAfter?.sideA?.id, 'p-4');
  assert.equal(finalAfter?.winnerId, null);
  assert.equal(finalAfter?.state, 'ready');
});

test('validation profil rejette identifiant invalide et trop de comptes de jeu', () => {
  const bad = validateProfileInput({
    displayName: 'A',
    handle: 'mauvais pseudo!',
    skillLevel: 'confirme',
    preferredRole: 'joueur',
    bio: 'ok',
    rawGameAccounts: '1,2,3,4,5,6,7,8,9',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.displayName);
  assert.ok(bad.errors.handle);
  assert.ok(bad.errors.gameAccounts);
});

test('formatFcfa affiche des entiers en FCFA sans décimales', () => {
  assert.equal(formatFcfa(0), '0 FCFA');
  assert.equal(formatFcfa(1500), '1 500 FCFA');
  assert.equal(formatFcfa(25000.4), '25 000 FCFA');
  assert.equal(formatFcfa(100000), '100 000 FCFA');
});
