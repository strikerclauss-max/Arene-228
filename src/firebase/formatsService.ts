import { doc, serverTimestamp, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { generateSingleEliminationBracket } from '../domain/competition';
import {
  computeNextOccurrenceUtc,
  generateDoubleEliminationBracket,
  generateGslGroups,
  generateRoundRobinSchedule,
  generateSwissRound,
  serializeBrResultLine,
  type BattleRoyaleEntry,
  type FormatMatchNode,
} from '../domain/formats';
import type { SeedingEntry } from '../domain/seeding';
import type {
  CompetitionParticipant,
  ParticipantDoc,
  PersistedMatchDoc,
  TournamentDoc,
  TournamentStatus,
} from '../domain/types';
import { createTournament, persistedMatchesToBracket } from './arenaService';

function toCompetitionParticipants(docs: readonly ParticipantDoc[]): CompetitionParticipant[] {
  return docs.map((p) => ({
    id: p.id,
    name: p.displayName,
    skillRating: p.skillRating,
    preSeed: p.hasPreSeed && typeof p.preSeed === 'number' ? p.preSeed : null,
    locked: p.locked,
  }));
}

function formatNodeToPayload(
  tournamentId: string,
  stageId: string,
  match: FormatMatchNode,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    tournamentId,
    stageId,
    round: match.round,
    position: match.position,
    bestOf: match.bestOf,
    state: match.state,
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    isThirdPlace: Boolean(match.isThirdPlace),
    isBye: match.isBye,
    updatedAt: serverTimestamp(),
  };
  if (match.sideA) {
    payload.sideAId = match.sideA.id;
    payload.sideAName = match.sideA.name.slice(0, 60);
    if (match.sideA.seed >= 1) payload.sideASeed = match.sideA.seed;
  }
  if (match.sideB) {
    payload.sideBId = match.sideB.id;
    payload.sideBName = match.sideB.name.slice(0, 60);
    if (match.sideB.seed >= 1) payload.sideBSeed = match.sideB.seed;
  }
  if (match.winnerId) payload.winnerId = match.winnerId;
  if (match.nextMatchId) payload.nextMatchId = match.nextMatchId;
  if (match.nextMatchSlot) payload.nextMatchSlot = match.nextMatchSlot;
  if (match.loserNextMatchId) payload.loserNextMatchId = match.loserNextMatchId;
  if (match.loserNextMatchSlot) payload.loserNextMatchSlot = match.loserNextMatchSlot;
  if (match.bracketSide) payload.bracketSide = match.bracketSide;
  if (match.groupIndex !== undefined) payload.groupIndex = match.groupIndex;
  if (match.matchRole) payload.matchRole = match.matchRole.slice(0, 32);
  return payload;
}

export async function saveSeedingBatch(
  tournamentId: string,
  entries: readonly SeedingEntry[],
): Promise<void> {
  const path = `tournaments/${tournamentId}/participants`;
  try {
    const batch = writeBatch(db);
    entries.forEach((entry, idx) => {
      const payload: Record<string, unknown> = {
        seed: idx + 1,
        hasPreSeed: entry.hasPreSeed && entry.preSeed !== null,
        locked: entry.locked,
        updatedAt: serverTimestamp(),
      };
      if (entry.hasPreSeed && entry.preSeed !== null) {
        payload.preSeed = Math.round(entry.preSeed);
      }
      batch.update(doc(db, 'tournaments', tournamentId, 'participants', entry.id), payload);
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function launchTournamentByFormat(input: {
  tournament: TournamentDoc;
  confirmedParticipants: ParticipantDoc[];
  seedingMode: 'competitive' | 'direct';
}): Promise<void> {
  const { tournament, confirmedParticipants, seedingMode } = input;
  const compList = toCompetitionParticipants(confirmedParticipants);
  const path = `tournaments/${tournament.id}/matches`;

  let nodes: FormatMatchNode[] = [];
  if (tournament.format === 'single_elim') {
    nodes = generateSingleEliminationBracket(compList, {
      seedingMode,
      hasThirdPlace: tournament.hasThirdPlace,
    });
  } else if (tournament.format === 'double_elim') {
    nodes = generateDoubleEliminationBracket(compList, seedingMode);
  } else if (tournament.format === 'round_robin') {
    nodes = generateRoundRobinSchedule(compList);
  } else if (tournament.format === 'swiss') {
    nodes = generateSwissRound(compList, [], 1);
  } else if (tournament.format === 'gsl') {
    if (compList.length < 4) {
      throw new Error('Le format GSL nécessite au moins 4 participants confirmés.');
    }
    nodes = generateGslGroups(compList);
  } else if (tournament.format === 'battle_royale') {
    // Battle Royale démarre sans arbre de matchs ; l'organisateur saisit les manches.
    await updateDoc(doc(db, 'tournaments', tournament.id), {
      status: 'running' as TournamentStatus,
      currentStage: 'main',
      updatedAt: serverTimestamp(),
    });
    return;
  }

  try {
    const batch = writeBatch(db);
    for (const node of nodes) {
      batch.set(
        doc(db, 'tournaments', tournament.id, 'matches', node.id),
        formatNodeToPayload(tournament.id, 'main', node),
      );
    }
    batch.update(doc(db, 'tournaments', tournament.id), {
      status: 'running' as TournamentStatus,
      currentStage: 'main',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function generateNextSwissRoundBatch(input: {
  tournamentId: string;
  participants: ParticipantDoc[];
  existingMatches: PersistedMatchDoc[];
}): Promise<number> {
  const swissDocs = input.existingMatches.filter((m) => m.stageId === 'main');
  const maxRound = swissDocs.reduce((max, m) => Math.max(max, m.round), 0);
  const nextRound = maxRound + 1;

  const compList = toCompetitionParticipants(
    input.participants.filter((p) => p.status === 'checked_in'),
  );
  const existingNodes: FormatMatchNode[] = persistedMatchesToBracket(swissDocs).map((b, i) => ({
    ...b,
    bracketSide: swissDocs[i]?.bracketSide,
    groupIndex: swissDocs[i]?.groupIndex,
    matchRole: swissDocs[i]?.matchRole,
  }));

  const newNodes = generateSwissRound(compList, existingNodes, nextRound);
  const path = `tournaments/${input.tournamentId}/matches`;
  try {
    const batch = writeBatch(db);
    for (const node of newNodes) {
      batch.set(
        doc(db, 'tournaments', input.tournamentId, 'matches', node.id),
        formatNodeToPayload(input.tournamentId, 'main', node),
      );
    }
    await batch.commit();
    return nextRound;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function appendBattleRoyaleResult(
  tournament: TournamentDoc,
  entry: BattleRoyaleEntry,
): Promise<void> {
  const path = `tournaments/${tournament.id}`;
  const line = serializeBrResultLine(entry);
  const next = [...(tournament.brResults ?? []), line].slice(-200);
  try {
    await updateDoc(doc(db, path), {
      brResults: next,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function launchPlayoffStageFromQualifiers(input: {
  tournament: TournamentDoc;
  qualifiedParticipants: CompetitionParticipant[];
}): Promise<void> {
  if (input.qualifiedParticipants.length < 2) {
    throw new Error('Au moins 2 qualifiés sont nécessaires pour lancer la phase finale.');
  }
  const bracket = generateSingleEliminationBracket(input.qualifiedParticipants, {
    seedingMode: 'competitive',
    hasThirdPlace: input.tournament.hasThirdPlace,
  });
  const path = `tournaments/${input.tournament.id}/matches`;
  try {
    const batch = writeBatch(db);
    for (const m of bracket) {
      const id = `po-${m.id}`;
      const node: FormatMatchNode = {
        ...m,
        id,
        nextMatchId: m.nextMatchId ? `po-${m.nextMatchId}` : null,
        loserNextMatchId: m.loserNextMatchId ? `po-${m.loserNextMatchId}` : null,
      };
      batch.set(
        doc(db, 'tournaments', input.tournament.id, 'matches', id),
        formatNodeToPayload(input.tournament.id, 'playoffs', node),
      );
    }
    batch.update(doc(db, 'tournaments', input.tournament.id), {
      currentStage: 'playoffs',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function duplicateNextOccurrence(tournament: TournamentDoc): Promise<string> {
  const freq = tournament.recurrence ?? 'weekly';
  const nextDate = computeNextOccurrenceUtc(
    tournament.startsAtUtc,
    freq === 'none' ? 'weekly' : freq,
  );
  return createTournament({
    spaceId: tournament.spaceId,
    gameId: tournament.gameId,
    ownerId: tournament.ownerId,
    name: `${tournament.name}`,
    teamSize: tournament.teamSize,
    startsAtUtc: nextDate,
    minParticipants: tournament.minParticipants,
    maxParticipants: tournament.maxParticipants,
    hasThirdPlace: tournament.hasThirdPlace,
    allowSubstitutes: tournament.allowSubstitutes,
    allowCoaches: tournament.allowCoaches,
    captainConfirms: tournament.captainConfirms,
    publicChat: tournament.publicChat,
    visibility: tournament.visibility,
    prizeText: tournament.prizeText,
    checkInMinutesBefore: tournament.checkInMinutesBefore,
    lobbyTimeoutMinutes: tournament.lobbyTimeoutMinutes,
    gameTimeoutMinutes: tournament.gameTimeoutMinutes,
    autoRun: tournament.autoRun,
    autoStartMatches: tournament.autoStartMatches,
    format: tournament.format,
    recurrence: tournament.recurrence,
    playoffStageEnabled: tournament.playoffStageEnabled,
    qualifyCount: tournament.qualifyCount,
    brKillPoints: tournament.brKillPoints,
    brPlacementPoints: tournament.brPlacementPoints,
  });
}

// Re-export helper so callers can use Timestamp if needed without extra import
export { Timestamp };
