import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendLogEntry,
  applyVetoBan,
  computeReadyTransition,
  evaluateLobbyExpiration,
  evaluateMatchReports,
  formatCountdown,
  isSafeProofUrl,
  prioritizeControlRoomMatches,
} from './matchRoom';
import type { MatchReportDoc, PersistedMatchDoc } from './types';

function makeReport(partial: Partial<MatchReportDoc> & Pick<MatchReportDoc, 'side' | 'scoreA' | 'scoreB' | 'claimedWinnerId'>): MatchReportDoc {
  return {
    id: `rep-${partial.side}`,
    tournamentId: 'tr-1',
    matchId: 'r1-m1',
    authorId: `u-${partial.side}`,
    createdAt: new Date('2026-12-27T12:00:00Z'),
    ...partial,
  };
}

test('computeReadyTransition passe le match en cours uniquement quand A et B sont prêts', () => {
  assert.equal(computeReadyTransition('ready', true, false), 'ready');
  assert.equal(computeReadyTransition('ready', false, true), 'ready');
  assert.equal(computeReadyTransition('ready', true, true), 'ongoing');
  assert.equal(computeReadyTransition('waiting', true, true), 'waiting');
});

test('evaluateLobbyExpiration applique forfait simple et intervention admin sur double absence', () => {
  const deadline = new Date('2026-12-27T12:10:00Z');
  assert.equal(evaluateLobbyExpiration(false, false, deadline, new Date('2026-12-27T12:05:00Z')).expired, false);

  const single = evaluateLobbyExpiration(true, false, deadline, new Date('2026-12-27T12:10:01Z'));
  assert.equal(single.expired, true);
  assert.equal(single.outcome?.status, 'forfeit');

  const doubleAbsent = evaluateLobbyExpiration(false, false, deadline, new Date('2026-12-27T12:11:00Z'));
  assert.equal(doubleAbsent.expired, true);
  assert.equal(doubleAbsent.outcome?.status, 'admin_needed');
});

test('applyVetoBan respecte le tour, interdit les doublons et termine quand il reste 1 carte', () => {
  const pool = ['Ascent', 'Bind', 'Haven'];
  const wrongTurn = applyVetoBan({ pool, bans: [], turn: 'A', actorSide: 'B', item: 'Bind' });
  assert.equal(wrongTurn.valid, false);

  const step1 = applyVetoBan({ pool, bans: [], turn: 'A', actorSide: 'A', item: 'Bind' });
  assert.equal(step1.valid, true);
  assert.equal(step1.nextTurn, 'B');
  assert.equal(step1.complete, false);

  const dup = applyVetoBan({ pool, bans: step1.nextBans, turn: step1.nextTurn, actorSide: 'B', item: 'Bind' });
  assert.equal(dup.valid, false);

  const step2 = applyVetoBan({ pool, bans: step1.nextBans, turn: step1.nextTurn, actorSide: 'B', item: 'Ascent' });
  assert.equal(step2.valid, true);
  assert.equal(step2.complete, true);
  assert.deepEqual(step2.remaining, ['Haven']);
});

test('evaluateMatchReports gère attente 10 min, auto-validation, validation immédiate et litige', () => {
  const t0 = new Date('2026-12-27T12:00:00Z');
  const deadline = new Date('2026-12-27T12:10:00Z');
  const repA = makeReport({ side: 'A', scoreA: 2, scoreB: 1, claimedWinnerId: 'pA', createdAt: t0 });

  const waiting = evaluateMatchReports([repA], deadline, new Date('2026-12-27T12:04:00Z'));
  assert.equal(waiting.kind, 'awaiting_opponent');
  if (waiting.kind === 'awaiting_opponent') {
    assert.equal(formatCountdown(waiting.remainingMs), '06:00');
  }

  const autoReady = evaluateMatchReports([repA], deadline, new Date('2026-12-27T12:10:00Z'));
  assert.equal(autoReady.kind, 'auto_validate_ready');

  const repBMatch = makeReport({ side: 'B', scoreA: 2, scoreB: 1, claimedWinnerId: 'pA', createdAt: new Date('2026-12-27T12:02:00Z') });
  const validated = evaluateMatchReports([repA, repBMatch], deadline, new Date('2026-12-27T12:03:00Z'));
  assert.equal(validated.kind, 'validated');

  const repBConflict = makeReport({ side: 'B', scoreA: 1, scoreB: 2, claimedWinnerId: 'pB', createdAt: new Date('2026-12-27T12:02:00Z') });
  const dispute = evaluateMatchReports([repA, repBConflict], deadline, new Date('2026-12-27T12:03:00Z'));
  assert.equal(dispute.kind, 'dispute');
});

test('isSafeProofUrl accepte uniquement https:// ou chaîne vide', () => {
  assert.equal(isSafeProofUrl(''), true);
  assert.equal(isSafeProofUrl('https://exemple.org/preuve.png'), true);
  assert.equal(isSafeProofUrl('http://exemple.org/preuve.png'), false);
  assert.equal(isSafeProofUrl('javascript:alert(1)'), false);
});

test('prioritizeControlRoomMatches place les litiges et interventions admin en premier et exclut les exemptions', () => {
  const mk = (id: string, state: PersistedMatchDoc['state'], extra?: Partial<PersistedMatchDoc>): PersistedMatchDoc => ({
    id,
    tournamentId: 'tr-1',
    stageId: 'main',
    round: 1,
    position: 0,
    bestOf: 1,
    state,
    scoreA: 0,
    scoreB: 0,
    isBye: false,
    ...extra,
  });

  const sorted = prioritizeControlRoomMatches([
    mk('done', 'completed'),
    mk('bye', 'completed', { isBye: true }),
    mk('ready', 'ready'),
    mk('admin', 'ready', { adminInterventionNeeded: true }),
    mk('dispute', 'dispute'),
  ]);
  assert.deepEqual(sorted.map((m) => m.id), ['dispute', 'admin', 'ready', 'done']);
});

test('appendLogEntry conserve les 30 dernières entrées maximum', () => {
  let log: string[] = [];
  for (let i = 1; i <= 35; i++) {
    log = appendLogEntry(log, `Entrée ${i}`, new Date('2026-12-27T14:05:00Z'));
  }
  assert.equal(log.length, 30);
  assert.ok(log[0].includes('Entrée 6'));
  assert.ok(log[29].includes('Entrée 35'));
});
