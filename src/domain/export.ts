import {
  DEFAULT_BR_KILL_POINTS,
  DEFAULT_BR_PLACEMENT_POINTS,
  computeBattleRoyaleStandings,
  computeRoundRobinOrSwissStandings,
  parseBrResultLine,
  type BattleRoyaleEntry,
  type FormatMatchNode,
} from './formats';
import type {
  BracketMatch,
  CompetitionParticipant,
  ParticipantDoc,
  PersistedMatchDoc,
  TournamentDoc,
} from './types';

function toExportFormatNodes(matches: PersistedMatchDoc[]): FormatMatchNode[] {
  return matches.map((m) => ({
    id: m.id,
    round: m.round,
    position: m.position,
    bestOf: m.bestOf,
    sideA: m.sideAId
      ? {
          id: m.sideAId,
          name: m.sideAName ?? '',
          seed: m.sideASeed ?? 0,
          hasPreSeed: false,
          skillRating: 0,
        }
      : null,
    sideB: m.sideBId
      ? {
          id: m.sideBId,
          name: m.sideBName ?? '',
          seed: m.sideBSeed ?? 0,
          hasPreSeed: false,
          skillRating: 0,
        }
      : null,
    scoreA: m.scoreA,
    scoreB: m.scoreB,
    winnerId: m.winnerId ?? null,
    state: m.state,
    isBye: m.isBye,
    isThirdPlace: m.isThirdPlace,
    nextMatchId: m.nextMatchId ?? null,
    nextMatchSlot: m.nextMatchSlot ?? null,
    bracketSide: m.bracketSide,
    groupIndex: m.groupIndex,
    matchRole: m.matchRole,
  } satisfies BracketMatch & FormatMatchNode));
}

function toCompetitionParticipants(participants: ParticipantDoc[]): CompetitionParticipant[] {
  return participants
    .filter((p) => p.status !== 'withdrawn' && p.status !== 'disqualified')
    .map((p) => ({
      id: p.id,
      name: p.displayName,
      skillRating: p.skillRating,
      preSeed: p.hasPreSeed && typeof p.preSeed === 'number' ? p.preSeed : null,
      locked: p.locked,
    }));
}

/**
 * RFC 4180 CSV cell escaping with formula-injection protection
 * for spreadsheet tools (Excel, Sheets, LibreOffice).
 */
export function csvEscapeCell(value: string | number | boolean | null | undefined): string {
  let raw = value === null || value === undefined ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(raw)) {
    raw = `'${raw}`;
  }
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function slugifyFilename(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'tournament'
  );
}

export function buildMatchSheetCsv(
  tournament: TournamentDoc,
  matches: PersistedMatchDoc[],
  locale: 'fr' | 'en' = 'fr',
): string {
  const header =
    locale === 'en'
      ? [
          'Match ID',
          'Stage',
          'Bracket',
          'Round',
          'Position',
          'Best Of',
          'Side A',
          'Seed A',
          'Score A',
          'Side B',
          'Seed B',
          'Score B',
          'Winner',
          'Status',
          'Bye',
          'Scheduled UTC',
        ]
      : [
          'ID Match',
          'Phase',
          'Tableau',
          'Ronde',
          'Position',
          'Bo',
          'Camp A',
          'Seed A',
          'Score A',
          'Camp B',
          'Seed B',
          'Score B',
          'Vainqueur',
          'Statut',
          'Exemption',
          'Horaire UTC',
        ];

  const sorted = [...matches].sort((a, b) => {
    if ((a.stageId ?? 'main') !== (b.stageId ?? 'main')) {
      return (a.stageId ?? 'main').localeCompare(b.stageId ?? 'main');
    }
    if (a.round !== b.round) return a.round - b.round;
    return a.position - b.position;
  });

  const rows = sorted.map((m) => {
    const winnerName =
      m.winnerId === m.sideAId
        ? m.sideAName ?? ''
        : m.winnerId === m.sideBId
          ? m.sideBName ?? ''
          : '';
    return [
      m.id,
      m.stageId ?? 'main',
      m.bracketSide ?? (m.isThirdPlace ? 'third_place' : 'main'),
      m.round,
      m.position + 1,
      m.bestOf,
      m.sideAName ?? '',
      m.sideASeed ?? '',
      m.scoreA,
      m.sideBName ?? '',
      m.sideBSeed ?? '',
      m.scoreB,
      winnerName,
      m.state,
      m.isBye ? 'yes' : 'no',
      m.scheduledAtUtc ? m.scheduledAtUtc.toISOString() : '',
    ]
      .map(csvEscapeCell)
      .join(',');
  });

  const meta = `# ${csvEscapeCell(tournament.name)} (${tournament.format})`;
  return [meta, header.map(csvEscapeCell).join(','), ...rows].join('\r\n');
}

export function buildStandingsData(
  tournament: TournamentDoc,
  participants: ParticipantDoc[],
  matches: PersistedMatchDoc[],
): Array<Record<string, string | number>> {
  const mainMatches = matches.filter((m) => m.stageId !== 'playoffs');

  if (tournament.format === 'battle_royale') {
    const entries = (tournament.brResults ?? [])
      .map(parseBrResultLine)
      .filter((e): e is BattleRoyaleEntry => e !== null);
    const standings = computeBattleRoyaleStandings(
      entries,
      tournament.brPlacementPoints ?? DEFAULT_BR_PLACEMENT_POINTS,
      tournament.brKillPoints ?? DEFAULT_BR_KILL_POINTS,
    );
    return standings.map((s, idx) => ({
      rank: idx + 1,
      participantId: s.participantId,
      player: s.displayName,
      bestPlacement: s.bestPlacement,
      placementPoints: s.placementPoints,
      killPoints: s.killPoints,
      totalPoints: s.totalPoints,
    }));
  }

  if (tournament.format === 'round_robin' || tournament.format === 'swiss' || tournament.format === 'gsl') {
    const comp = toCompetitionParticipants(participants);
    const nodes = toExportFormatNodes(mainMatches);
    const standings = computeRoundRobinOrSwissStandings(comp, nodes);
    return standings.map((s, idx) => ({
      rank: idx + 1,
      participantId: s.participantId,
      player: s.name,
      played: s.played,
      wins: s.wins,
      draws: s.draws,
      losses: s.losses,
      diff: s.diff,
      buchholz: Number(s.buchholz.toFixed(1)),
      sonnebornBerger: Number(s.sonnebornBerger.toFixed(1)),
      score: s.score,
    }));
  }

  // Single / double elimination summary by participant & match wins
  const winsMap = new Map<string, number>();
  const lossesMap = new Map<string, number>();
  for (const m of matches) {
    if (m.isBye || m.state !== 'completed' || !m.winnerId) continue;
    winsMap.set(m.winnerId, (winsMap.get(m.winnerId) ?? 0) + 1);
    const loserId = m.winnerId === m.sideAId ? m.sideBId : m.sideAId;
    if (loserId) lossesMap.set(loserId, (lossesMap.get(loserId) ?? 0) + 1);
  }

  return [...participants]
    .sort((a, b) => {
      const wa = winsMap.get(a.id) ?? 0;
      const wb = winsMap.get(b.id) ?? 0;
      if (wb !== wa) return wb - wa;
      const sa = a.seed ?? 9999;
      const sb = b.seed ?? 9999;
      return sa - sb;
    })
    .map((p, idx) => ({
      rank: idx + 1,
      participantId: p.id,
      player: p.displayName,
      seed: p.seed ?? '',
      status: p.status,
      wins: winsMap.get(p.id) ?? 0,
      losses: lossesMap.get(p.id) ?? 0,
    }));
}

export function buildStandingsCsv(
  tournament: TournamentDoc,
  participants: ParticipantDoc[],
  matches: PersistedMatchDoc[],
): string {
  const data = buildStandingsData(tournament, participants, matches);
  if (data.length === 0) {
    return `# ${csvEscapeCell(tournament.name)}\r\nrank,player`;
  }
  const columns = Object.keys(data[0]);
  const headerLine = columns.map(csvEscapeCell).join(',');
  const lines = data.map((row) => columns.map((col) => csvEscapeCell(row[col])).join(','));
  return [`# ${csvEscapeCell(tournament.name)} (${tournament.format})`, headerLine, ...lines].join(
    '\r\n',
  );
}

export function buildTournamentJsonExport(
  tournament: TournamentDoc,
  participants: ParticipantDoc[],
  matches: PersistedMatchDoc[],
): string {
  const standings = buildStandingsData(tournament, participants, matches);
  const payload = {
    exportedAt: new Date().toISOString(),
    tournament: {
      id: tournament.id,
      name: tournament.name,
      gameId: tournament.gameId,
      format: tournament.format,
      status: tournament.status,
      teamSize: tournament.teamSize,
      startsAtUtc: tournament.startsAtUtc.toISOString(),
      maxParticipants: tournament.maxParticipants,
      prizeText: tournament.prizeText ?? null,
      championName: tournament.championName ?? null,
    },
    participants: participants.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      status: p.status,
      seed: p.seed ?? null,
      skillRating: p.skillRating,
    })),
    standings,
    matches: matches.map((m) => ({
      id: m.id,
      stageId: m.stageId ?? 'main',
      bracketSide: m.bracketSide ?? null,
      round: m.round,
      position: m.position,
      bestOf: m.bestOf,
      sideAName: m.sideAName ?? null,
      sideBName: m.sideBName ?? null,
      scoreA: m.scoreA,
      scoreB: m.scoreB,
      winnerId: m.winnerId ?? null,
      state: m.state,
      isBye: m.isBye,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
