import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceDemoBracketMatch,
  computeSingleEliminationPodium,
  generateSingleEliminationBracket,
} from './competition';
import {
  canTransitionTournamentStatus,
  decideRegistrationSlot,
  evaluateTournamentLaunchGuard,
  pickNextWaitlistCandidate,
  slugifySpaceName,
  validateTournamentInput,
} from './tournamentLifecycle';
import type { CompetitionParticipant } from './types';

function makeParticipants(count: number): CompetitionParticipant[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    name: `Joueur ${idx + 1}`,
    skillRating: 1400 - idx * 25,
  }));
}

test('lancement bloqué sous le minimum de confirmés avec message explicite', () => {
  const participants = [
    { status: 'registered' as const },
    { status: 'checked_in' as const },
    { status: 'registered' as const },
  ];
  const guard = evaluateTournamentLaunchGuard(participants, 4);
  assert.equal(guard.canLaunch, false);
  assert.equal(guard.confirmedCount, 1);
  assert.equal(guard.missingCount, 3);
  assert.ok(guard.message?.includes('1 confirmé'));

  const okGuard = evaluateTournamentLaunchGuard(
    [{ status: 'checked_in' }, { status: 'checked_in' }],
    2,
  );
  assert.equal(okGuard.canLaunch, true);
});

test('liste d’attente automatique et promotion du premier en attente', () => {
  assert.equal(decideRegistrationSlot(3, 4), 'registered');
  assert.equal(decideRegistrationSlot(4, 4), 'waitlist');

  const candidate = pickNextWaitlistCandidate([
    { id: 'w-2', status: 'waitlist', waitlistOrder: 2 },
    { id: 'r-1', status: 'registered' },
    { id: 'w-1', status: 'waitlist', waitlistOrder: 1 },
  ]);
  assert.equal(candidate?.id, 'w-1');
});

test('transitions de cycle de vie du tournoi', () => {
  assert.equal(canTransitionTournamentStatus('draft', 'published'), true);
  assert.equal(canTransitionTournamentStatus('draft', 'running'), false);
  assert.equal(canTransitionTournamentStatus('completed', 'running'), false);
  assert.equal(canTransitionTournamentStatus('checkin', 'seeding'), true);
});

test('sans petite finale : les deux perdants des demi-finales sont 3e ex æquo', () => {
  let bracket = generateSingleEliminationBracket(makeParticipants(4), {
    seedingMode: 'competitive',
    hasThirdPlace: false,
  });
  bracket = advanceDemoBracketMatch(bracket, 'r1-m1', 'p-1', 2, 0);
  bracket = advanceDemoBracketMatch(bracket, 'r1-m2', 'p-2', 2, 1);
  bracket = advanceDemoBracketMatch(bracket, 'r2-m1', 'p-1', 3, 1);

  const podium = computeSingleEliminationPodium(bracket);
  assert.equal(podium[0].rank, 1);
  assert.equal(podium[0].participantId, 'p-1');
  assert.equal(podium[1].rank, 2);
  assert.equal(podium[1].participantId, 'p-2');

  const thirds = podium.filter((p) => p.rank === 3);
  assert.equal(thirds.length, 2);
  assert.equal(thirds[0].tied, true);
  assert.equal(thirds[1].tied, true);
});

test('avec petite finale : création du match 3e place et classement complet 1-4', () => {
  let bracket = generateSingleEliminationBracket(makeParticipants(4), {
    seedingMode: 'competitive',
    hasThirdPlace: true,
  });
  assert.ok(bracket.some((m) => m.id === 'third-place' && m.isThirdPlace));

  bracket = advanceDemoBracketMatch(bracket, 'r1-m1', 'p-1', 2, 0);
  bracket = advanceDemoBracketMatch(bracket, 'r1-m2', 'p-2', 2, 0);

  const thirdMatch = bracket.find((m) => m.id === 'third-place');
  assert.equal(thirdMatch?.state, 'ready');
  assert.equal(thirdMatch?.sideA?.id, 'p-4');
  assert.equal(thirdMatch?.sideB?.id, 'p-3');

  bracket = advanceDemoBracketMatch(bracket, 'r2-m1', 'p-1', 3, 2);
  bracket = advanceDemoBracketMatch(bracket, 'third-place', 'p-3', 2, 1);

  const podium = computeSingleEliminationPodium(bracket);
  assert.deepEqual(
    podium.map((p) => ({ rank: p.rank, id: p.participantId, tied: p.tied })),
    [
      { rank: 1, id: 'p-1', tied: false },
      { rank: 2, id: 'p-2', tied: false },
      { rank: 3, id: 'p-3', tied: false },
      { rank: 4, id: 'p-4', tied: false },
    ],
  );
});

test('idempotence : reconfirmer le même vainqueur ne réinitialise pas le tour suivant', () => {
  let bracket = generateSingleEliminationBracket(makeParticipants(4), 'competitive');
  bracket = advanceDemoBracketMatch(bracket, 'r1-m1', 'p-1', 2, 0);
  bracket = advanceDemoBracketMatch(bracket, 'r1-m2', 'p-2', 2, 0);
  bracket = advanceDemoBracketMatch(bracket, 'r2-m1', 'p-1', 2, 1);
  // Double clic / revalidation du même vainqueur
  bracket = advanceDemoBracketMatch(bracket, 'r1-m1', 'p-1', 2, 0);

  const finalMatch = bracket.find((m) => m.id === 'r2-m1');
  assert.equal(finalMatch?.winnerId, 'p-1');
  assert.equal(finalMatch?.state, 'completed');
});

test('slugifySpaceName et validateTournamentInput', () => {
  assert.equal(slugifySpaceName('Ligue Élite Lomé 228!'), 'ligue-elite-lome-228');

  const invalid = validateTournamentInput({
    name: 'Ok',
    gameId: 'efootball',
    teamSize: 1,
    startsAtLocal: '',
    minParticipants: 8,
    maxParticipants: 4,
    prizeText: '50 000 FCFA',
    checkInMinutesBefore: 30,
    lobbyTimeoutMinutes: 10,
    gameTimeoutMinutes: 10,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.startsAtLocal);
  assert.ok(invalid.errors.participants);
});
