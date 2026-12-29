import {
  advanceDemoBracketMatch,
  generateSingleEliminationBracket,
  nextPowerOfTwo,
  sortParticipantsForSeeding,
} from './competition';
import type {
  BracketMatch,
  CompetitionParticipant,
  SeededParticipant,
  SeedingMode,
} from './types';

export type RecurrenceFrequency = 'none' | 'hourly' | 'daily' | 'weekly' | 'monthly';

export interface FormatMatchNode extends BracketMatch {
  bracketSide?: 'winners' | 'losers' | 'grand_final' | 'group' | 'swiss' | 'round_robin';
  groupIndex?: number;
  matchRole?: string;
}

// --- 1. DOUBLE ÉLIMINATION ---

export function generateDoubleEliminationBracket(
  participants: readonly CompetitionParticipant[],
  seedingMode: SeedingMode = 'competitive',
): FormatMatchNode[] {
  if (participants.length < 2) return [];
  const seeded = sortParticipantsForSeeding(participants);
  const bracketSize = nextPowerOfTwo(seeded.length);
  const totalWinnersRounds = Math.log2(bracketSize);

  const winnersRaw = generateSingleEliminationBracket(seeded, {
    seedingMode,
    hasThirdPlace: false,
  });

  const nodes = new Map<string, FormatMatchNode>();
  const wbMatches: FormatMatchNode[] = winnersRaw.map((m) => ({
    ...m,
    id: `wb-${m.id}`,
    nextMatchId: m.nextMatchId ? `wb-${m.nextMatchId}` : null,
    bracketSide: 'winners',
    matchRole: m.round === totalWinnersRounds ? 'winners_final' : 'winners',
  }));
  for (const m of wbMatches) nodes.set(m.id, m);

  if (bracketSize === 2) {
    // Avec 2 joueurs, une grande finale directe suffit avec avantage ou match décisif.
    const wbFinal = wbMatches[0];
    wbFinal.nextMatchId = 'gf-1';
    wbFinal.nextMatchSlot = 'A';
    nodes.set('gf-1', {
      id: 'gf-1',
      round: 1,
      position: 0,
      bestOf: 3,
      state: 'waiting',
      sideA: null,
      sideB: null,
      scoreA: 0,
      scoreB: 0,
      winnerId: null,
      nextMatchId: null,
      nextMatchSlot: null,
      loserNextMatchId: null,
      loserNextMatchSlot: null,
      isBye: false,
      bracketSide: 'grand_final',
      matchRole: 'grand_final',
    });
    return Array.from(nodes.values());
  }

  // Nombre de tours en repêchage : 2 * (totalWinnersRounds - 1)
  const totalLosersRounds = 2 * (totalWinnersRounds - 1);
  const lbRounds: FormatMatchNode[][] = [];

  for (let lr = 1; lr <= totalLosersRounds; lr++) {
    const matchCount = bracketSize / Math.pow(2, Math.floor((lr + 1) / 2) + 1);
    const row: FormatMatchNode[] = [];
    for (let pos = 0; pos < matchCount; pos++) {
      const id = `lb-r${lr}-m${pos + 1}`;
      const isEven = lr % 2 === 0;
      const nextMatchId =
        lr < totalLosersRounds
          ? isEven
            ? `lb-r${lr + 1}-m${Math.floor(pos / 2) + 1}`
            : `lb-r${lr + 1}-m${pos + 1}`
          : 'gf-1';
      const nextMatchSlot: 'A' | 'B' =
        lr < totalLosersRounds ? (isEven ? (pos % 2 === 0 ? 'A' : 'B') : 'A') : 'B';

      const node: FormatMatchNode = {
        id,
        round: lr,
        position: pos,
        bestOf: lr === totalLosersRounds ? 3 : 1,
        state: 'waiting',
        sideA: null,
        sideB: null,
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        nextMatchId,
        nextMatchSlot,
        loserNextMatchId: null,
        loserNextMatchSlot: null,
        isBye: false,
        bracketSide: 'losers',
        matchRole: lr === totalLosersRounds ? 'losers_final' : 'losers',
      };
      row.push(node);
      nodes.set(id, node);
    }
    lbRounds.push(row);
  }

  // Routing des perdants du tableau principal vers le repêchage
  const wbByRound = new Map<number, FormatMatchNode[]>();
  for (const m of wbMatches) {
    const list = wbByRound.get(m.round) ?? [];
    list.push(m);
    wbByRound.set(m.round, list);
  }

  const wbR1 = (wbByRound.get(1) ?? []).sort((a, b) => a.position - b.position);
  wbR1.forEach((m, idx) => {
    const targetPos = Math.floor(idx / 2);
    const target = lbRounds[0]?.[targetPos];
    if (target) {
      m.loserNextMatchId = target.id;
      m.loserNextMatchSlot = idx % 2 === 0 ? 'A' : 'B';
    }
  });

  for (let wr = 2; wr <= totalWinnersRounds; wr++) {
    const row = (wbByRound.get(wr) ?? []).sort((a, b) => a.position - b.position);
    const targetLr = 2 * (wr - 1);
    const targetRow = lbRounds[targetLr - 1] ?? [];
    row.forEach((m, idx) => {
      // Inverser légèrement pour limiter les revanches rapides
      const mirroredIdx = targetRow.length - 1 - idx;
      const target = targetRow[mirroredIdx >= 0 ? mirroredIdx : idx];
      if (target) {
        m.loserNextMatchId = target.id;
        m.loserNextMatchSlot = 'B';
      }
    });
  }

  // Grande finale
  const wbFinal = wbByRound.get(totalWinnersRounds)?.[0];
  if (wbFinal) {
    wbFinal.nextMatchId = 'gf-1';
    wbFinal.nextMatchSlot = 'A';
  }
  nodes.set('gf-1', {
    id: 'gf-1',
    round: totalWinnersRounds + 1,
    position: 0,
    bestOf: 3,
    state: 'waiting',
    sideA: null,
    sideB: null,
    scoreA: 0,
    scoreB: 0,
    winnerId: null,
    nextMatchId: null,
    nextMatchSlot: null,
    loserNextMatchId: null,
    loserNextMatchSlot: null,
    isBye: false,
    bracketSide: 'grand_final',
    matchRole: 'grand_final',
  });

  // Marquer comme terminées les cases LB R1 qui reçoivent deux exemptions du tour 1 WB
  for (const m of lbRounds[0] ?? []) {
    const feeders = wbR1.filter((w) => w.loserNextMatchId === m.id);
    const bothBye = feeders.length === 2 && feeders.every((f) => f.isBye);
    if (bothBye) {
      m.isBye = true;
      m.state = 'completed';
    }
  }

  return Array.from(nodes.values());
}

export function advanceFormatMatch(
  matches: readonly FormatMatchNode[],
  matchId: string,
  winnerId: string,
  scoreA?: number,
  scoreB?: number,
): FormatMatchNode[] {
  const updated = advanceDemoBracketMatch(matches, matchId, winnerId, scoreA, scoreB);
  const meta = new Map(matches.map((m) => [m.id, m]));
  return updated.map((m) => {
    const prev = meta.get(m.id);
    return {
      ...m,
      bracketSide: prev?.bracketSide,
      groupIndex: prev?.groupIndex,
      matchRole: prev?.matchRole,
    };
  });
}

// --- 2. TOUTES RONDES (ROUND ROBIN) ---

export function generateRoundRobinSchedule(
  participants: readonly CompetitionParticipant[],
): FormatMatchNode[] {
  if (participants.length < 2) return [];
  const seeded = sortParticipantsForSeeding(participants);
  const list: (SeededParticipant | null)[] = [...seeded];
  if (list.length % 2 === 1) {
    list.push(null); // Repos
  }

  const n = list.length;
  const totalRounds = n - 1;
  const half = n / 2;
  const matches: FormatMatchNode[] = [];

  for (let round = 0; round < totalRounds; round++) {
    let pos = 0;
    for (let i = 0; i < half; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (!a || !b) continue;
      matches.push({
        id: `rr-r${round + 1}-m${pos + 1}`,
        round: round + 1,
        position: pos,
        bestOf: 1,
        state: 'ready',
        sideA: round % 2 === 0 ? a : b,
        sideB: round % 2 === 0 ? b : a,
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        nextMatchId: null,
        nextMatchSlot: null,
        isBye: false,
        bracketSide: 'round_robin',
        matchRole: 'round_robin',
      });
      pos++;
    }
    // Rotation méthode cercle (le 1er reste fixe)
    const fixed = list[0];
    const last = list.pop()!;
    list.splice(1, 0, last);
    list[0] = fixed;
  }

  return matches;
}

export interface StandingsRow {
  participantId: string;
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  diff: number;
  score: number;
  buchholz: number;
  sonnebornBerger: number;
}

export function computeRoundRobinOrSwissStandings(
  participants: readonly CompetitionParticipant[],
  matches: readonly FormatMatchNode[],
): StandingsRow[] {
  const rows = new Map<string, StandingsRow>();
  for (const p of participants) {
    rows.set(p.id, {
      participantId: p.id,
      name: p.name,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      diff: 0,
      score: 0,
      buchholz: 0,
      sonnebornBerger: 0,
    });
  }

  for (const m of matches) {
    if (m.state !== 'completed') continue;
    if (m.isBye && m.sideA && !m.sideB) {
      const a = rows.get(m.sideA.id);
      if (a) {
        a.played += 1;
        a.wins += 1;
        a.score += 1;
      }
      continue;
    }
    if (!m.sideA || !m.sideB) continue;
    const a = rows.get(m.sideA.id);
    const b = rows.get(m.sideB.id);
    if (!a || !b) continue;

    a.played += 1;
    b.played += 1;
    a.pointsFor += m.scoreA;
    a.pointsAgainst += m.scoreB;
    b.pointsFor += m.scoreB;
    b.pointsAgainst += m.scoreA;

    if (m.winnerId === m.sideA.id) {
      a.wins += 1;
      a.score += 1;
      b.losses += 1;
    } else if (m.winnerId === m.sideB.id) {
      b.wins += 1;
      b.score += 1;
      a.losses += 1;
    } else {
      a.draws += 1;
      b.draws += 1;
      a.score += 0.5;
      b.score += 0.5;
    }
  }

  for (const row of rows.values()) {
    row.diff = row.pointsFor - row.pointsAgainst;
  }

  // Buchholz & Sonneborn-Berger
  for (const m of matches) {
    if (m.state !== 'completed' || m.isBye || !m.sideA || !m.sideB) continue;
    const a = rows.get(m.sideA.id);
    const b = rows.get(m.sideB.id);
    if (!a || !b) continue;

    a.buchholz += b.score;
    b.buchholz += a.score;

    if (m.winnerId === m.sideA.id) {
      a.sonnebornBerger += b.score;
    } else if (m.winnerId === m.sideB.id) {
      b.sonnebornBerger += a.score;
    } else {
      a.sonnebornBerger += b.score * 0.5;
      b.sonnebornBerger += a.score * 0.5;
    }
  }

  return Array.from(rows.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
    if (b.sonnebornBerger !== a.sonnebornBerger) return b.sonnebornBerger - a.sonnebornBerger;
    if (b.diff !== a.diff) return b.diff - a.diff;
    return a.name.localeCompare(b.name);
  });
}

// --- 3. SYSTÈME SUISSE ---

export function generateSwissRound(
  participants: readonly CompetitionParticipant[],
  existingMatches: readonly FormatMatchNode[],
  roundNumber: number,
): FormatMatchNode[] {
  if (participants.length < 2) return [];
  const seeded = sortParticipantsForSeeding(participants);
  const byId = new Map(seeded.map((p) => [p.id, p]));
  const standings = computeRoundRobinOrSwissStandings(seeded, existingMatches);

  const playedPairs = new Set<string>();
  const byeRecipients = new Set<string>();
  for (const m of existingMatches) {
    if (m.isBye && m.sideA) {
      byeRecipients.add(m.sideA.id);
    } else if (m.sideA && m.sideB) {
      playedPairs.add([m.sideA.id, m.sideB.id].sort().join('::'));
    }
  }

  const ordered =
    roundNumber === 1
      ? seeded.map((p) => p.id)
      : standings.map((r) => r.participantId);

  const pool = [...ordered];
  const roundMatches: FormatMatchNode[] = [];
  let pos = 0;

  // Attribuer le repos si nombre impair au dernier joueur n'ayant pas encore eu d'exemption
  if (pool.length % 2 === 1) {
    let byeIdx = pool.length - 1;
    for (let i = pool.length - 1; i >= 0; i--) {
      if (!byeRecipients.has(pool[i])) {
        byeIdx = i;
        break;
      }
    }
    const [byeId] = pool.splice(byeIdx, 1);
    const byePlayer = byId.get(byeId) ?? null;
    if (byePlayer) {
      roundMatches.push({
        id: `sw-r${roundNumber}-bye`,
        round: roundNumber,
        position: 99,
        bestOf: 1,
        state: 'completed',
        sideA: byePlayer,
        sideB: null,
        scoreA: 1,
        scoreB: 0,
        winnerId: byePlayer.id,
        nextMatchId: null,
        nextMatchSlot: null,
        isBye: true,
        bracketSide: 'swiss',
        matchRole: 'swiss_bye',
      });
    }
  }

  const paired = new Set<string>();
  for (let i = 0; i < pool.length; i++) {
    const idA = pool[i];
    if (paired.has(idA)) continue;

    let chosenIdx = -1;
    // Préférer un adversaire jamais affronté
    for (let j = i + 1; j < pool.length; j++) {
      const idB = pool[j];
      if (paired.has(idB)) continue;
      const key = [idA, idB].sort().join('::');
      if (!playedPairs.has(key)) {
        chosenIdx = j;
        break;
      }
    }
    // Repli si tout le monde s'est déjà affronté
    if (chosenIdx === -1) {
      for (let j = i + 1; j < pool.length; j++) {
        if (!paired.has(pool[j])) {
          chosenIdx = j;
          break;
        }
      }
    }

    if (chosenIdx === -1) break;
    const idB = pool[chosenIdx];
    paired.add(idA);
    paired.add(idB);

    const sideA = byId.get(idA) ?? null;
    const sideB = byId.get(idB) ?? null;
    roundMatches.push({
      id: `sw-r${roundNumber}-m${pos + 1}`,
      round: roundNumber,
      position: pos,
      bestOf: 1,
      state: 'ready',
      sideA,
      sideB,
      scoreA: 0,
      scoreB: 0,
      winnerId: null,
      nextMatchId: null,
      nextMatchSlot: null,
      isBye: false,
      bracketSide: 'swiss',
      matchRole: 'swiss',
    });
    pos++;
  }

  return roundMatches;
}

// --- 4. GSL (GROUPES DE 4 À DOUBLE ÉLIMINATION) ---

export function generateGslGroups(
  participants: readonly CompetitionParticipant[],
): FormatMatchNode[] {
  const seeded = sortParticipantsForSeeding(participants);
  const groupCount = Math.floor(seeded.length / 4);
  if (groupCount === 0) return [];

  const matches: FormatMatchNode[] = [];
  for (let g = 0; g < groupCount; g++) {
    const slice = seeded.slice(g * 4, g * 4 + 4);
    const p = `g${g + 1}`;
    const winnersId = `${p}-winners`;
    const elimId = `${p}-elim`;
    const deciderId = `${p}-decider`;

    matches.push(
      {
        id: `${p}-m1`,
        round: 1,
        position: 0,
        bestOf: 1,
        state: 'ready',
        sideA: slice[0],
        sideB: slice[3],
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        nextMatchId: winnersId,
        nextMatchSlot: 'A',
        loserNextMatchId: elimId,
        loserNextMatchSlot: 'A',
        isBye: false,
        bracketSide: 'group',
        groupIndex: g,
        matchRole: 'opening',
      },
      {
        id: `${p}-m2`,
        round: 1,
        position: 1,
        bestOf: 1,
        state: 'ready',
        sideA: slice[1],
        sideB: slice[2],
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        nextMatchId: winnersId,
        nextMatchSlot: 'B',
        loserNextMatchId: elimId,
        loserNextMatchSlot: 'B',
        isBye: false,
        bracketSide: 'group',
        groupIndex: g,
        matchRole: 'opening',
      },
      {
        id: winnersId,
        round: 2,
        position: 0,
        bestOf: 1,
        state: 'waiting',
        sideA: null,
        sideB: null,
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        nextMatchId: null,
        nextMatchSlot: null,
        loserNextMatchId: deciderId,
        loserNextMatchSlot: 'A',
        isBye: false,
        bracketSide: 'group',
        groupIndex: g,
        matchRole: 'winners',
      },
      {
        id: elimId,
        round: 2,
        position: 1,
        bestOf: 1,
        state: 'waiting',
        sideA: null,
        sideB: null,
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        nextMatchId: deciderId,
        nextMatchSlot: 'B',
        loserNextMatchId: null,
        loserNextMatchSlot: null,
        isBye: false,
        bracketSide: 'group',
        groupIndex: g,
        matchRole: 'elimination',
      },
      {
        id: deciderId,
        round: 3,
        position: 0,
        bestOf: 3,
        state: 'waiting',
        sideA: null,
        sideB: null,
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        nextMatchId: null,
        nextMatchSlot: null,
        loserNextMatchId: null,
        loserNextMatchSlot: null,
        isBye: false,
        bracketSide: 'group',
        groupIndex: g,
        matchRole: 'decider',
      },
    );
  }
  return matches;
}

export function getGslGroupQualifiers(
  groupMatches: readonly FormatMatchNode[],
): { first: SeededParticipant | null; second: SeededParticipant | null } {
  const winners = groupMatches.find((m) => m.matchRole === 'winners');
  const decider = groupMatches.find((m) => m.matchRole === 'decider');
  const pick = (m?: FormatMatchNode) =>
    m && m.state === 'completed' && m.winnerId
      ? m.sideA?.id === m.winnerId
        ? m.sideA
        : m.sideB
      : null;
  return { first: pick(winners), second: pick(decider) };
}

// --- 5. BATTLE ROYALE & CHACUN POUR SOI ---

export const DEFAULT_BR_PLACEMENT_POINTS = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1];
export const DEFAULT_BR_KILL_POINTS = 1;

export interface BattleRoyaleEntry {
  participantId: string;
  displayName: string;
  placement: number;
  kills: number;
}

export interface BattleRoyaleStanding {
  participantId: string;
  displayName: string;
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
  bestPlacement: number;
  kills: number;
}

export function parseBrResultLine(line: string): BattleRoyaleEntry | null {
  const parts = line.split('|');
  if (parts.length < 4) return null;
  const placement = Number(parts[2]);
  const kills = Number(parts[3]);
  if (!Number.isInteger(placement) || placement < 1 || !Number.isInteger(kills) || kills < 0) {
    return null;
  }
  return {
    participantId: parts[0],
    displayName: parts[1],
    placement,
    kills,
  };
}

export function serializeBrResultLine(entry: BattleRoyaleEntry): string {
  const safeName = entry.displayName.replace(/\|/g, ' ').trim().slice(0, 60);
  return `${entry.participantId}|${safeName}|${entry.placement}|${entry.kills}`;
}

export function computeBattleRoyaleStandings(
  entries: readonly BattleRoyaleEntry[],
  placementPointsTable: readonly number[] = DEFAULT_BR_PLACEMENT_POINTS,
  killPointsValue: number = DEFAULT_BR_KILL_POINTS,
): BattleRoyaleStanding[] {
  const byId = new Map<string, BattleRoyaleStanding>();

  for (const e of entries) {
    const pPts =
      e.placement >= 1 && e.placement <= placementPointsTable.length
        ? placementPointsTable[e.placement - 1]
        : 0;
    const kPts = e.kills * killPointsValue;
    const existing = byId.get(e.participantId);
    if (!existing) {
      byId.set(e.participantId, {
        participantId: e.participantId,
        displayName: e.displayName,
        placementPoints: pPts,
        killPoints: kPts,
        totalPoints: pPts + kPts,
        bestPlacement: e.placement,
        kills: e.kills,
      });
    } else {
      existing.placementPoints += pPts;
      existing.killPoints += kPts;
      existing.totalPoints += pPts + kPts;
      existing.bestPlacement = Math.min(existing.bestPlacement, e.placement);
      existing.kills += e.kills;
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.bestPlacement !== b.bestPlacement) return a.bestPlacement - b.bestPlacement;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return a.displayName.localeCompare(b.displayName);
  });
}

// --- 6. RÉCURRENCE ---

export function computeNextOccurrenceUtc(baseUtc: Date, frequency: RecurrenceFrequency): Date {
  const next = new Date(baseUtc.getTime());
  if (frequency === 'hourly') {
    next.setUTCHours(next.getUTCHours() + 1);
  } else if (frequency === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (frequency === 'monthly') {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
}
