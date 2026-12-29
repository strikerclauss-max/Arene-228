import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMatchSheetCsv,
  buildStandingsCsv,
  buildTournamentJsonExport,
  csvEscapeCell,
  slugifyFilename,
} from './export';
import type { ParticipantDoc, PersistedMatchDoc, TournamentDoc } from './types';

const baseTournament: TournamentDoc = {
  id: 'tr-test',
  spaceId: 'sp-1',
  ownerId: 'u-1',
  gameId: 'efootball',
  name: 'Coupe Lomé, 2026',
  format: 'round_robin',
  teamSize: 1,
  startsAtUtc: new Date('2026-12-30T18:00:00Z'),
  minParticipants: 2,
  maxParticipants: 8,
  hasThirdPlace: false,
  allowSubstitutes: false,
  allowCoaches: false,
  captainConfirms: false,
  publicChat: true,
  visibility: 'public',
  status: 'running',
  autoRun: false,
  autoStartMatches: false,
  prizeText: '',
  checkInMinutesBefore: 15,
  lobbyTimeoutMinutes: 10,
  gameTimeoutMinutes: 10,
};

const participants: ParticipantDoc[] = [
  {
    id: 'p1',
    userId: 'u-p1',
    tournamentId: 'tr-test',
    displayName: 'Kossi',
    skillRating: 1200,
    hasPreSeed: false,
    locked: false,
    status: 'checked_in',
    seed: 1,
  },
  {
    id: 'p2',
    userId: 'u-p2',
    tournamentId: 'tr-test',
    displayName: '=CMD()',
    skillRating: 1100,
    hasPreSeed: false,
    locked: false,
    status: 'checked_in',
    seed: 2,
  },
];

const matches: PersistedMatchDoc[] = [
  {
    id: 'm1',
    tournamentId: 'tr-test',
    round: 1,
    position: 0,
    bestOf: 1,
    sideAId: 'p1',
    sideAName: 'Kossi',
    sideASeed: 1,
    sideBId: 'p2',
    sideBName: '=CMD()',
    sideBSeed: 2,
    scoreA: 3,
    scoreB: 1,
    winnerId: 'p1',
    state: 'completed',
    isBye: false,
    isThirdPlace: false,
    stageId: 'main',
  },
];

test('csvEscapeCell escapes quotes/commas and neutralizes formula injection', () => {
  assert.equal(csvEscapeCell('plain'), 'plain');
  assert.equal(csvEscapeCell('Lomé, Togo'), '"Lomé, Togo"');
  assert.equal(csvEscapeCell('a"b'), '"a""b"');
  assert.equal(csvEscapeCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvEscapeCell('+441234'), "'+441234");
  assert.equal(csvEscapeCell(-5), '-5');
});

test('buildMatchSheetCsv outputs localized headers and neutralized cells', () => {
  const csvEn = buildMatchSheetCsv(baseTournament, matches, 'en');
  assert.ok(csvEn.includes('Match ID,Stage,Bracket,Round'));
  assert.ok(csvEn.includes("'=CMD()"));
  assert.ok(csvEn.includes('Kossi,1,3'));
  assert.ok(csvEn.includes('completed'));

  const csvFr = buildMatchSheetCsv(baseTournament, matches, 'fr');
  assert.ok(csvFr.includes('ID Match,Phase,Tableau,Ronde'));
});

test('buildStandingsCsv ranks round-robin winners first', () => {
  const csv = buildStandingsCsv(baseTournament, participants, matches);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], '# "Coupe Lomé, 2026" (round_robin)');
  assert.ok(lines[2].startsWith('1,p1,Kossi,1,1,0,0,2,'));
});

test('buildTournamentJsonExport produces valid JSON with standings and matches', () => {
  const raw = buildTournamentJsonExport(baseTournament, participants, matches);
  const parsed = JSON.parse(raw) as {
    tournament: { id: string; format: string };
    participants: unknown[];
    standings: Array<{ player: string; score: number }>;
    matches: unknown[];
  };
  assert.equal(parsed.tournament.id, 'tr-test');
  assert.equal(parsed.participants.length, 2);
  assert.equal(parsed.matches.length, 1);
  assert.equal(parsed.standings[0].player, 'Kossi');
  assert.equal(parsed.standings[0].score, 1);
});

test('slugifyFilename strips accents and punctuation safely', () => {
  assert.equal(slugifyFilename('Coupe d’Été — Lomé 2026!'), 'coupe-d-ete-lome-2026');
});
