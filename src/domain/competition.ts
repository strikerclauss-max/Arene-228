import type {
  BracketMatch,
  CheckInOutcome,
  CompetitionParticipant,
  MatchReportInput,
  ReportResolution,
  SeededParticipant,
  SeedingMode,
} from './types';

export interface SingleElimOptions {
  seedingMode?: SeedingMode;
  hasThirdPlace?: boolean;
}

/**
 * Trie les participants en garantissant qu'un pré-seed explicite (même 0 ou négatif)
 * passe toujours avant un participant sans pré-seed.
 */
export function sortParticipantsForSeeding(
  participants: readonly CompetitionParticipant[],
): SeededParticipant[] {
  const sorted = [...participants].sort((a, b) => {
    const aHas = typeof a.preSeed === 'number' && Number.isFinite(a.preSeed);
    const bHas = typeof b.preSeed === 'number' && Number.isFinite(b.preSeed);

    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    if (aHas && bHas) {
      const diff = (a.preSeed as number) - (b.preSeed as number);
      if (diff !== 0) return diff;
    }

    const ratingDiff = b.skillRating - a.skillRating;
    if (ratingDiff !== 0) return ratingDiff;

    return a.id.localeCompare(b.id);
  });

  return sorted.map((participant, index) => ({
    ...participant,
    hasPreSeed: typeof participant.preSeed === 'number' && Number.isFinite(participant.preSeed),
    seed: index + 1,
  }));
}

export function nextPowerOfTwo(count: number): number {
  if (count <= 2) return 2;
  let size = 1;
  while (size < count) {
    size *= 2;
  }
  return size;
}

/**
 * Génère l'ordre des paires du premier tour en mode compétitif :
 * les têtes de série n°1 et n°2 sont aux deux extrémités du tableau.
 */
export function buildCompetitiveSeedOrder(bracketSize: number): number[] {
  let order = [1, 2];
  while (order.length < bracketSize) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
}

export function generateSingleEliminationBracket(
  participants: readonly CompetitionParticipant[],
  modeOrOptions: SeedingMode | SingleElimOptions = 'competitive',
): BracketMatch[] {
  if (participants.length < 2) {
    return [];
  }

  const options: SingleElimOptions =
    typeof modeOrOptions === 'string'
      ? { seedingMode: modeOrOptions, hasThirdPlace: false }
      : modeOrOptions;
  const mode = options.seedingMode ?? 'competitive';
  const hasThirdPlace = Boolean(options.hasThirdPlace && participants.length >= 4);

  const seeded = sortParticipantsForSeeding(participants);
  const bracketSize = nextPowerOfTwo(seeded.length);
  const totalRounds = Math.log2(bracketSize);
  const bySeed = new Map<number, SeededParticipant>();
  for (const p of seeded) {
    bySeed.set(p.seed, p);
  }

  const seedOrder =
    mode === 'competitive'
      ? buildCompetitiveSeedOrder(bracketSize)
      : Array.from({ length: bracketSize }, (_, i) => i + 1);

  const matchesById = new Map<string, BracketMatch>();
  const rounds: BracketMatch[][] = [];

  for (let round = 1; round <= totalRounds; round++) {
    const matchCount = bracketSize / Math.pow(2, round);
    const roundMatches: BracketMatch[] = [];

    for (let position = 0; position < matchCount; position++) {
      const id = `r${round}-m${position + 1}`;
      const nextMatchId =
        round < totalRounds ? `r${round + 1}-m${Math.floor(position / 2) + 1}` : null;
      const nextMatchSlot = round < totalRounds ? (position % 2 === 0 ? 'A' : 'B') : null;

      let sideA: SeededParticipant | null = null;
      let sideB: SeededParticipant | null = null;
      let isBye = false;
      let state: BracketMatch['state'] = 'waiting';
      let winnerId: string | null = null;

      if (round === 1) {
        const seedA = seedOrder[position * 2];
        const seedB = seedOrder[position * 2 + 1];
        sideA = bySeed.get(seedA) ?? null;
        sideB = bySeed.get(seedB) ?? null;

        if (sideA && !sideB) {
          isBye = true;
          state = 'completed';
          winnerId = sideA.id;
        } else if (!sideA && sideB) {
          isBye = true;
          state = 'completed';
          winnerId = sideB.id;
        } else if (sideA && sideB) {
          state = 'ready';
        }
      }

      const match: BracketMatch = {
        id,
        round,
        position,
        bestOf: round === totalRounds ? 3 : 1,
        state,
        sideA,
        sideB,
        scoreA: 0,
        scoreB: 0,
        winnerId,
        nextMatchId,
        nextMatchSlot,
        loserNextMatchId: null,
        loserNextMatchSlot: null,
        isThirdPlace: false,
        isBye,
      };
      roundMatches.push(match);
      matchesById.set(id, match);
    }
    rounds.push(roundMatches);
  }

  // Petite finale (match pour la 3e place) entre les perdants des demi-finales
  if (hasThirdPlace && totalRounds >= 2) {
    const semiRound = rounds[totalRounds - 2];
    const thirdPlaceId = 'third-place';
    const thirdPlaceMatch: BracketMatch = {
      id: thirdPlaceId,
      round: totalRounds,
      position: 1,
      bestOf: 1,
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
      isThirdPlace: true,
      isBye: false,
    };

    if (semiRound[0]) {
      semiRound[0].loserNextMatchId = thirdPlaceId;
      semiRound[0].loserNextMatchSlot = 'A';
    }
    if (semiRound[1]) {
      semiRound[1].loserNextMatchId = thirdPlaceId;
      semiRound[1].loserNextMatchSlot = 'B';
    }
    matchesById.set(thirdPlaceId, thirdPlaceMatch);
  }

  // Propager les exemptions (BYEs) du tour 1 vers le tour 2
  for (const firstRoundMatch of rounds[0]) {
    if (firstRoundMatch.isBye && firstRoundMatch.winnerId && firstRoundMatch.nextMatchId) {
      const winner =
        firstRoundMatch.sideA?.id === firstRoundMatch.winnerId
          ? firstRoundMatch.sideA
          : firstRoundMatch.sideB;
      const nextMatch = matchesById.get(firstRoundMatch.nextMatchId);
      if (nextMatch && winner) {
        if (firstRoundMatch.nextMatchSlot === 'A') {
          nextMatch.sideA = winner;
        } else {
          nextMatch.sideB = winner;
        }
        if (nextMatch.sideA && nextMatch.sideB) {
          nextMatch.state = 'ready';
        }
      }
    }
  }

  return Array.from(matchesById.values());
}

export interface PodiumEntry {
  rank: number;
  tied: boolean;
  participantId: string;
  name: string;
}

/**
 * Calcule le podium final d'un tableau à élimination directe.
 * Sans petite finale, les deux perdants des demi-finales sont 3e ex æquo.
 */
export function computeSingleEliminationPodium(
  matches: readonly BracketMatch[],
): PodiumEntry[] {
  const finalMatch = matches.find((m) => !m.isThirdPlace && !m.nextMatchId);
  if (!finalMatch || finalMatch.state !== 'completed' || !finalMatch.winnerId) {
    return [];
  }

  const champion =
    finalMatch.sideA?.id === finalMatch.winnerId ? finalMatch.sideA : finalMatch.sideB;
  const runnerUp =
    finalMatch.sideA?.id === finalMatch.winnerId ? finalMatch.sideB : finalMatch.sideA;

  const podium: PodiumEntry[] = [];
  if (champion) {
    podium.push({ rank: 1, tied: false, participantId: champion.id, name: champion.name });
  }
  if (runnerUp) {
    podium.push({ rank: 2, tied: false, participantId: runnerUp.id, name: runnerUp.name });
  }

  const thirdPlaceMatch = matches.find((m) => m.isThirdPlace);
  if (thirdPlaceMatch) {
    if (thirdPlaceMatch.state === 'completed' && thirdPlaceMatch.winnerId) {
      const third =
        thirdPlaceMatch.sideA?.id === thirdPlaceMatch.winnerId
          ? thirdPlaceMatch.sideA
          : thirdPlaceMatch.sideB;
      const fourth =
        thirdPlaceMatch.sideA?.id === thirdPlaceMatch.winnerId
          ? thirdPlaceMatch.sideB
          : thirdPlaceMatch.sideA;
      if (third) podium.push({ rank: 3, tied: false, participantId: third.id, name: third.name });
      if (fourth) podium.push({ rank: 4, tied: false, participantId: fourth.id, name: fourth.name });
    }
    return podium;
  }

  // Sans petite finale : les perdants des demi-finales sont 3e ex æquo
  const semiRound = finalMatch.round - 1;
  if (semiRound >= 1) {
    const semis = matches.filter((m) => !m.isThirdPlace && m.round === semiRound);
    const losers = semis
      .map((semi) => {
        if (!semi.winnerId || semi.isBye) return null;
        return semi.sideA?.id === semi.winnerId ? semi.sideB : semi.sideA;
      })
      .filter((p): p is SeededParticipant => Boolean(p));

    if (losers.length > 0) {
      for (const loser of losers) {
        podium.push({
          rank: 3,
          tied: losers.length > 1,
          participantId: loser.id,
          name: loser.name,
        });
      }
    }
  }

  return podium;
}

/**
 * Résout l'expiration du délai « rejoindre le salon ».
 * Double absence => intervention administrative requise.
 */
export function resolveMatchCheckIn(sideAPresent: boolean, sideBPresent: boolean): CheckInOutcome {
  if (sideAPresent && sideBPresent) {
    return { status: 'ready' };
  }
  if (sideAPresent && !sideBPresent) {
    return {
      status: 'forfeit',
      winnerSide: 'A',
      reason: 'Absence de l’adversaire B à l’expiration du délai de salon.',
    };
  }
  if (!sideAPresent && sideBPresent) {
    return {
      status: 'forfeit',
      winnerSide: 'B',
      reason: 'Absence de l’adversaire A à l’expiration du délai de salon.',
    };
  }
  return {
    status: 'admin_needed',
    reason: 'Double absence détectée : intervention manuelle d’un administrateur requise.',
  };
}

/**
 * Compare les déclarations des deux camps pour valider ou bloquer en litige.
 */
export function reconcileMatchReports(
  reportA: MatchReportInput | null,
  reportB: MatchReportInput | null,
): ReportResolution {
  if (reportA && !reportB) {
    return { status: 'awaiting_opponent', submittedBy: reportA.side };
  }
  if (!reportA && reportB) {
    return { status: 'awaiting_opponent', submittedBy: reportB.side };
  }
  if (!reportA && !reportB) {
    return { status: 'dispute', reason: 'Aucune déclaration soumise.' };
  }

  const a = reportA as MatchReportInput;
  const b = reportB as MatchReportInput;

  const sameScore = a.scoreA === b.scoreA && a.scoreB === b.scoreB;
  const sameWinner = a.claimedWinnerId === b.claimedWinnerId;

  if (sameScore && sameWinner) {
    return {
      status: 'validated',
      scoreA: a.scoreA,
      scoreB: a.scoreB,
      winnerId: a.claimedWinnerId,
    };
  }

  return {
    status: 'dispute',
    reason: `Déclarations contradictoires (${a.scoreA}-${a.scoreB} contre ${b.scoreA}-${b.scoreB}). Tableau bloqué.`,
  };
}

/**
 * Fait avancer un vainqueur dans le tableau de façon immuable et route le perdant vers la petite finale si présente.
 */
export function advanceDemoBracketMatch(
  matches: readonly BracketMatch[],
  matchId: string,
  winnerId: string,
  scoreA?: number,
  scoreB?: number,
): BracketMatch[] {
  const clone = matches.map((m) => ({ ...m }));
  const byId = new Map<string, BracketMatch>();
  for (const m of clone) {
    byId.set(m.id, m);
  }

  const target = byId.get(matchId);
  if (!target || !target.sideA || !target.sideB) {
    return clone;
  }

  const winner =
    target.sideA.id === winnerId ? target.sideA : target.sideB.id === winnerId ? target.sideB : null;
  if (!winner) {
    return clone;
  }
  const loser = target.sideA.id === winner.id ? target.sideB : target.sideA;

  const previousWinnerId = target.winnerId;
  target.winnerId = winner.id;
  target.state = 'completed';
  target.scoreA =
    typeof scoreA === 'number' ? scoreA : winner.id === target.sideA.id ? 2 : 0;
  target.scoreB =
    typeof scoreB === 'number' ? scoreB : winner.id === target.sideB.id ? 2 : 0;

  // Idempotence : ne rien réinitialiser si le même vainqueur est reconfirmé
  if (previousWinnerId === winner.id) {
    return clone;
  }

  const clearDownstream = (node: BracketMatch, removedTeamId: string) => {
    if (!node.nextMatchId || !node.nextMatchSlot) return;
    const downstream = byId.get(node.nextMatchId);
    if (!downstream) return;
    if (node.nextMatchSlot === 'A' && downstream.sideA?.id === removedTeamId) {
      downstream.sideA = null;
    }
    if (node.nextMatchSlot === 'B' && downstream.sideB?.id === removedTeamId) {
      downstream.sideB = null;
    }
    const downstreamWinner = downstream.winnerId;
    downstream.winnerId = null;
    downstream.scoreA = 0;
    downstream.scoreB = 0;
    downstream.state = downstream.sideA && downstream.sideB ? 'ready' : 'waiting';
    if (downstreamWinner) {
      clearDownstream(downstream, downstreamWinner);
    }
  };

  if (target.nextMatchId && target.nextMatchSlot) {
    const next = byId.get(target.nextMatchId);
    if (next) {
      if (target.nextMatchSlot === 'A') {
        next.sideA = winner;
      } else {
        next.sideB = winner;
      }

      if (previousWinnerId !== null) {
        const staleNextWinner = next.winnerId;
        next.winnerId = null;
        next.scoreA = 0;
        next.scoreB = 0;
        next.state = next.sideA && next.sideB ? 'ready' : 'waiting';
        if (staleNextWinner) {
          clearDownstream(next, staleNextWinner);
        }
      } else if (next.sideA && next.sideB && next.state === 'waiting') {
        next.state = 'ready';
      }
    }
  }

  if (target.loserNextMatchId && target.loserNextMatchSlot && loser) {
    const thirdMatch = byId.get(target.loserNextMatchId);
    if (thirdMatch) {
      if (target.loserNextMatchSlot === 'A') {
        thirdMatch.sideA = loser;
      } else {
        thirdMatch.sideB = loser;
      }
      if (previousWinnerId !== null) {
        thirdMatch.winnerId = null;
        thirdMatch.scoreA = 0;
        thirdMatch.scoreB = 0;
      }
      thirdMatch.state = thirdMatch.sideA && thirdMatch.sideB ? 'ready' : 'waiting';
    }
  }

  return clone;
}
