import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import {
  advanceDemoBracketMatch,
  generateSingleEliminationBracket,
} from '../domain/competition';
import { appendLogEntry } from '../domain/matchRoom';
import { pickNextWaitlistCandidate } from '../domain/tournamentLifecycle';
import type {
  BracketMatch,
  CompetitionParticipant,
  ParticipantDoc,
  ParticipantStatus,
  PersistedMatchDoc,
  SpaceDoc,
  SpaceMemberDoc,
  SpaceRole,
  SpaceVisibility,
  TournamentDoc,
  TournamentStatus,
  TournamentVisibility,
} from '../domain/types';

function makeSafeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${random}`;
}

function toJsDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function mapSpaceDoc(id: string, data: Record<string, unknown>): SpaceDoc {
  return {
    id,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? ''),
    description: typeof data.description === 'string' ? data.description : '',
    ownerId: String(data.ownerId ?? ''),
    visibility: (data.visibility === 'unlisted' ? 'unlisted' : 'public') as SpaceVisibility,
    primaryColor: typeof data.primaryColor === 'string' ? data.primaryColor : '#101B3D',
    accentColor: typeof data.accentColor === 'string' ? data.accentColor : '#2447E8',
    sponsors: Array.isArray(data.sponsors)
      ? data.sponsors.filter((s): s is string => typeof s === 'string')
      : [],
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapTournamentDoc(id: string, data: Record<string, unknown>): TournamentDoc {
  return {
    id,
    spaceId: String(data.spaceId ?? ''),
    gameId: String(data.gameId ?? ''),
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    teamSize: Number(data.teamSize ?? 1),
    format: (data.format as TournamentDoc['format']) ?? 'single_elim',
    status: (data.status as TournamentStatus) ?? 'draft',
    visibility: (data.visibility as TournamentVisibility) ?? 'public',
    minParticipants: Number(data.minParticipants ?? 2),
    maxParticipants: Number(data.maxParticipants ?? 16),
    hasThirdPlace: Boolean(data.hasThirdPlace),
    allowSubstitutes: Boolean(data.allowSubstitutes),
    allowCoaches: Boolean(data.allowCoaches),
    captainConfirms: Boolean(data.captainConfirms),
    publicChat: data.publicChat !== false,
    prizeText: typeof data.prizeText === 'string' ? data.prizeText : '',
    checkInMinutesBefore: Number(data.checkInMinutesBefore ?? 30),
    lobbyTimeoutMinutes: Number(data.lobbyTimeoutMinutes ?? 10),
    gameTimeoutMinutes: Number(data.gameTimeoutMinutes ?? 10),
    autoRun: Boolean(data.autoRun),
    autoStartMatches: Boolean(data.autoStartMatches),
    startsAtUtc: toJsDate(data.startsAtUtc),
    championName: typeof data.championName === 'string' ? data.championName : undefined,
    recurrence:
      data.recurrence === 'hourly' ||
      data.recurrence === 'daily' ||
      data.recurrence === 'weekly' ||
      data.recurrence === 'monthly'
        ? data.recurrence
        : 'none',
    playoffStageEnabled: Boolean(data.playoffStageEnabled),
    qualifyCount: typeof data.qualifyCount === 'number' ? data.qualifyCount : undefined,
    currentStage: data.currentStage === 'playoffs' ? 'playoffs' : 'main',
    brKillPoints: typeof data.brKillPoints === 'number' ? data.brKillPoints : undefined,
    brPlacementPoints: Array.isArray(data.brPlacementPoints)
      ? data.brPlacementPoints.filter((n): n is number => typeof n === 'number')
      : undefined,
    brResults: Array.isArray(data.brResults)
      ? data.brResults.filter((s): s is string => typeof s === 'string')
      : undefined,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapParticipantDoc(id: string, data: Record<string, unknown>): ParticipantDoc {
  return {
    id,
    tournamentId: String(data.tournamentId ?? ''),
    userId: String(data.userId ?? ''),
    displayName: String(data.displayName ?? ''),
    status: (data.status as ParticipantStatus) ?? 'registered',
    hasPreSeed: Boolean(data.hasPreSeed),
    preSeed: typeof data.preSeed === 'number' ? data.preSeed : undefined,
    locked: Boolean(data.locked),
    seed: typeof data.seed === 'number' ? data.seed : undefined,
    skillRating: Number(data.skillRating ?? 1000),
    checkedInAt: data.checkedInAt,
    waitlistOrder: typeof data.waitlistOrder === 'number' ? data.waitlistOrder : undefined,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapMatchDoc(id: string, data: Record<string, unknown>): PersistedMatchDoc {
  return {
    id,
    tournamentId: String(data.tournamentId ?? ''),
    stageId: String(data.stageId ?? 'main'),
    round: Number(data.round ?? 1),
    position: Number(data.position ?? 0),
    bestOf: Number(data.bestOf ?? 1),
    state: (data.state as PersistedMatchDoc['state']) ?? 'waiting',
    scoreA: Number(data.scoreA ?? 0),
    scoreB: Number(data.scoreB ?? 0),
    sideAId: typeof data.sideAId === 'string' ? data.sideAId : undefined,
    sideAName: typeof data.sideAName === 'string' ? data.sideAName : undefined,
    sideASeed: typeof data.sideASeed === 'number' ? data.sideASeed : undefined,
    sideBId: typeof data.sideBId === 'string' ? data.sideBId : undefined,
    sideBName: typeof data.sideBName === 'string' ? data.sideBName : undefined,
    sideBSeed: typeof data.sideBSeed === 'number' ? data.sideBSeed : undefined,
    winnerId: typeof data.winnerId === 'string' ? data.winnerId : undefined,
    nextMatchId: typeof data.nextMatchId === 'string' ? data.nextMatchId : undefined,
    nextMatchSlot: data.nextMatchSlot === 'A' || data.nextMatchSlot === 'B' ? data.nextMatchSlot : undefined,
    loserNextMatchId: typeof data.loserNextMatchId === 'string' ? data.loserNextMatchId : undefined,
    loserNextMatchSlot:
      data.loserNextMatchSlot === 'A' || data.loserNextMatchSlot === 'B'
        ? data.loserNextMatchSlot
        : undefined,
    isThirdPlace: Boolean(data.isThirdPlace),
    isBye: Boolean(data.isBye),
    disputeReason: typeof data.disputeReason === 'string' ? data.disputeReason : undefined,
    readyA: Boolean(data.readyA),
    readyB: Boolean(data.readyB),
    gameCode: typeof data.gameCode === 'string' ? data.gameCode : undefined,
    scheduledAtUtc: data.scheduledAtUtc ? toJsDate(data.scheduledAtUtc) : undefined,
    lobbyDeadlineUtc: data.lobbyDeadlineUtc ? toJsDate(data.lobbyDeadlineUtc) : undefined,
    autoValidateAtUtc: data.autoValidateAtUtc ? toJsDate(data.autoValidateAtUtc) : undefined,
    firstReportSide:
      data.firstReportSide === 'A' || data.firstReportSide === 'B'
        ? data.firstReportSide
        : undefined,
    vetoEnabled: Boolean(data.vetoEnabled),
    vetoPool: Array.isArray(data.vetoPool)
      ? data.vetoPool.filter((v): v is string => typeof v === 'string')
      : undefined,
    vetoBans: Array.isArray(data.vetoBans)
      ? data.vetoBans.filter((v): v is string => typeof v === 'string')
      : undefined,
    vetoTurn: data.vetoTurn === 'A' || data.vetoTurn === 'B' ? data.vetoTurn : undefined,
    vetoComplete: Boolean(data.vetoComplete),
    adminInterventionNeeded: Boolean(data.adminInterventionNeeded),
    forfeitWinnerId: typeof data.forfeitWinnerId === 'string' ? data.forfeitWinnerId : undefined,
    resolutionLog: Array.isArray(data.resolutionLog)
      ? data.resolutionLog.filter((v): v is string => typeof v === 'string')
      : undefined,
    bracketSide:
      data.bracketSide === 'winners' ||
      data.bracketSide === 'losers' ||
      data.bracketSide === 'grand_final' ||
      data.bracketSide === 'group' ||
      data.bracketSide === 'swiss' ||
      data.bracketSide === 'round_robin'
        ? data.bracketSide
        : undefined,
    groupIndex: typeof data.groupIndex === 'number' ? data.groupIndex : undefined,
    matchRole: typeof data.matchRole === 'string' ? data.matchRole : undefined,
    updatedAt: data.updatedAt,
  };
}

export function persistedMatchesToBracket(docs: PersistedMatchDoc[]): BracketMatch[] {
  return docs.map((d) => ({
    id: d.id,
    round: d.round,
    position: d.position,
    bestOf: d.bestOf,
    state: d.state,
    sideA:
      d.sideAId && d.sideAName
        ? {
            id: d.sideAId,
            name: d.sideAName,
            seed: d.sideASeed ?? 0,
            skillRating: 1000,
            hasPreSeed: false,
          }
        : null,
    sideB:
      d.sideBId && d.sideBName
        ? {
            id: d.sideBId,
            name: d.sideBName,
            seed: d.sideBSeed ?? 0,
            skillRating: 1000,
            hasPreSeed: false,
          }
        : null,
    scoreA: d.scoreA,
    scoreB: d.scoreB,
    winnerId: d.winnerId ?? null,
    nextMatchId: d.nextMatchId ?? null,
    nextMatchSlot: d.nextMatchSlot ?? null,
    loserNextMatchId: d.loserNextMatchId ?? null,
    loserNextMatchSlot: d.loserNextMatchSlot ?? null,
    isThirdPlace: Boolean(d.isThirdPlace),
    isBye: d.isBye,
    disputeReason: d.disputeReason,
  }));
}

function bracketMatchToPayload(tournamentId: string, match: BracketMatch): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    tournamentId,
    stageId: 'main',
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
  if (match.disputeReason) payload.disputeReason = match.disputeReason.slice(0, 240);
  return payload;
}

// --- Espaces ---

export async function listPublicSpaces(): Promise<SpaceDoc[]> {
  const path = 'spaces';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'public'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapSpaceDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listOwnedSpaces(uid: string): Promise<SpaceDoc[]> {
  const path = 'spaces';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapSpaceDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getSpaceById(spaceId: string): Promise<SpaceDoc | null> {
  const path = `spaces/${spaceId}`;
  try {
    const snap = await getDoc(doc(db, 'spaces', spaceId));
    if (!snap.exists()) return null;
    return mapSpaceDoc(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createSpace(input: {
  ownerId: string;
  ownerDisplayName: string;
  name: string;
  slug: string;
  description: string;
  visibility: SpaceVisibility;
  primaryColor: string;
  accentColor: string;
}): Promise<string> {
  const spaceId = makeSafeId('sp');
  const spacePath = `spaces/${spaceId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'spaces', spaceId), {
      name: input.name.trim(),
      slug: input.slug.trim(),
      description: input.description.trim(),
      ownerId: input.ownerId,
      visibility: input.visibility,
      primaryColor: input.primaryColor,
      accentColor: input.accentColor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'spaces', spaceId, 'members', input.ownerId), {
      spaceId,
      userId: input.ownerId,
      role: 'owner' as SpaceRole,
      displayName: input.ownerDisplayName.trim().slice(0, 60) || 'Organisateur',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return spaceId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, spacePath);
  }
}

export async function listSpaceMembers(spaceId: string): Promise<SpaceMemberDoc[]> {
  const path = `spaces/${spaceId}/members`;
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        spaceId: String(data.spaceId ?? spaceId),
        userId: String(data.userId ?? d.id),
        role: (data.role as SpaceRole) ?? 'player',
        displayName: String(data.displayName ?? ''),
        joinedAt: data.joinedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// --- Tournois ---

export async function listPublicTournaments(): Promise<TournamentDoc[]> {
  const path = 'tournaments';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'public'), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapTournamentDoc(d.id, d.data()))
      .sort((a, b) => a.startsAtUtc.getTime() - b.startsAtUtc.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listOwnedTournaments(uid: string): Promise<TournamentDoc[]> {
  const path = 'tournaments';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapTournamentDoc(d.id, d.data()))
      .sort((a, b) => b.startsAtUtc.getTime() - a.startsAtUtc.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listSpaceTournaments(spaceId: string, viewerUid: string | null): Promise<TournamentDoc[]> {
  const path = 'tournaments';
  try {
    const results: TournamentDoc[] = [];
    const seen = new Set<string>();

    const publicQ = query(
      collection(db, path),
      where('spaceId', '==', spaceId),
      where('visibility', '==', 'public'),
      limit(30),
    );
    const pubSnap = await getDocs(publicQ);
    for (const d of pubSnap.docs) {
      seen.add(d.id);
      results.push(mapTournamentDoc(d.id, d.data()));
    }

    if (viewerUid) {
      const ownQ = query(
        collection(db, path),
        where('spaceId', '==', spaceId),
        where('ownerId', '==', viewerUid),
        limit(30),
      );
      const ownSnap = await getDocs(ownQ);
      for (const d of ownSnap.docs) {
        if (!seen.has(d.id)) {
          results.push(mapTournamentDoc(d.id, d.data()));
        }
      }
    }

    return results.sort((a, b) => a.startsAtUtc.getTime() - b.startsAtUtc.getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeTournament(
  tournamentId: string,
  onData: (tournament: TournamentDoc | null) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `tournaments/${tournamentId}`;
  return onSnapshot(
    doc(db, 'tournaments', tournamentId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData(mapTournamentDoc(snap.id, snap.data()));
      }
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeParticipants(
  tournamentId: string,
  onData: (participants: ParticipantDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `tournaments/${tournamentId}/participants`;
  const q = query(
    collection(db, path),
    where('tournamentId', '==', tournamentId),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => mapParticipantDoc(d.id, d.data()))
        .sort((a, b) => {
          if (a.hasPreSeed && !b.hasPreSeed) return -1;
          if (!a.hasPreSeed && b.hasPreSeed) return 1;
          if (a.hasPreSeed && b.hasPreSeed) {
            const diff = (a.preSeed ?? 0) - (b.preSeed ?? 0);
            if (diff !== 0) return diff;
          }
          if (a.seed && b.seed && a.seed !== b.seed) return a.seed - b.seed;
          return a.displayName.localeCompare(b.displayName);
        });
      onData(rows);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeMatches(
  tournamentId: string,
  onData: (matches: PersistedMatchDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `tournaments/${tournamentId}/matches`;
  const q = query(
    collection(db, path),
    where('tournamentId', '==', tournamentId),
    limit(256),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => mapMatchDoc(d.id, d.data()))
        .sort((a, b) => {
          if (a.round !== b.round) return a.round - b.round;
          if (a.isThirdPlace !== b.isThirdPlace) return a.isThirdPlace ? 1 : -1;
          return a.position - b.position;
        });
      onData(rows);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function createTournament(input: {
  spaceId: string;
  gameId: string;
  ownerId: string;
  name: string;
  teamSize: number;
  startsAtUtc: Date;
  minParticipants: number;
  maxParticipants: number;
  hasThirdPlace: boolean;
  allowSubstitutes: boolean;
  allowCoaches: boolean;
  captainConfirms: boolean;
  publicChat: boolean;
  visibility: TournamentVisibility;
  prizeText: string;
  checkInMinutesBefore: number;
  lobbyTimeoutMinutes: number;
  gameTimeoutMinutes: number;
  autoRun: boolean;
  autoStartMatches: boolean;
  format?: TournamentDoc['format'];
  recurrence?: TournamentDoc['recurrence'];
  playoffStageEnabled?: boolean;
  qualifyCount?: number;
  brKillPoints?: number;
  brPlacementPoints?: number[];
}): Promise<string> {
  const tournamentId = makeSafeId('tr');
  const path = `tournaments/${tournamentId}`;
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      spaceId: input.spaceId,
      gameId: input.gameId,
      ownerId: input.ownerId,
      name: input.name.trim(),
      teamSize: input.teamSize,
      format: input.format ?? 'single_elim',
      status: 'draft' as TournamentStatus,
      visibility: input.visibility,
      minParticipants: input.minParticipants,
      maxParticipants: input.maxParticipants,
      hasThirdPlace: input.hasThirdPlace,
      allowSubstitutes: input.allowSubstitutes,
      allowCoaches: input.allowCoaches,
      captainConfirms: input.captainConfirms,
      publicChat: input.publicChat,
      prizeText: input.prizeText.trim(),
      checkInMinutesBefore: input.checkInMinutesBefore,
      lobbyTimeoutMinutes: input.lobbyTimeoutMinutes,
      gameTimeoutMinutes: input.gameTimeoutMinutes,
      autoRun: input.autoRun,
      autoStartMatches: input.autoStartMatches,
      recurrence: input.recurrence ?? 'none',
      playoffStageEnabled: Boolean(input.playoffStageEnabled),
      currentStage: 'main',
      startsAtUtc: Timestamp.fromDate(input.startsAtUtc),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.playoffStageEnabled && input.qualifyCount) {
      payload.qualifyCount = input.qualifyCount;
    }
    if (input.format === 'battle_royale') {
      payload.brKillPoints = input.brKillPoints ?? 1;
      payload.brPlacementPoints = input.brPlacementPoints ?? [12, 9, 8, 7, 6, 5, 4, 3, 2, 1];
      payload.brResults = [];
    }
    batch.set(doc(db, 'tournaments', tournamentId), payload);
    await batch.commit();
    return tournamentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTournamentStatus(
  tournamentId: string,
  status: TournamentStatus,
  championName?: string,
): Promise<void> {
  const path = `tournaments/${tournamentId}`;
  try {
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (championName) payload.championName = championName.slice(0, 80);
    await updateDoc(doc(db, 'tournaments', tournamentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Participants & check-in ---

export async function registerSelfForTournament(input: {
  tournamentId: string;
  userId: string;
  displayName: string;
  status: 'registered' | 'waitlist';
  waitlistOrder?: number;
}): Promise<void> {
  const path = `tournaments/${input.tournamentId}/participants/${input.userId}`;
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      tournamentId: input.tournamentId,
      userId: input.userId,
      displayName: input.displayName.trim().slice(0, 60) || 'Joueur',
      status: input.status,
      hasPreSeed: false,
      locked: false,
      skillRating: 1000,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.status === 'waitlist' && input.waitlistOrder) {
      payload.waitlistOrder = input.waitlistOrder;
    }
    batch.set(doc(db, 'tournaments', input.tournamentId, 'participants', input.userId), payload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addParticipantByOrganizer(input: {
  tournamentId: string;
  displayName: string;
  skillRating: number;
  preSeed?: number | null;
  status: 'registered' | 'waitlist' | 'checked_in';
  waitlistOrder?: number;
}): Promise<string> {
  const participantId = makeSafeId('pt');
  const path = `tournaments/${input.tournamentId}/participants/${participantId}`;
  try {
    const hasPreSeed = typeof input.preSeed === 'number' && Number.isFinite(input.preSeed);
    const payload: Record<string, unknown> = {
      tournamentId: input.tournamentId,
      userId: participantId,
      displayName: input.displayName.trim().slice(0, 60),
      status: input.status,
      hasPreSeed,
      locked: false,
      skillRating: Math.max(0, Math.min(5000, Math.round(input.skillRating))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (hasPreSeed) payload.preSeed = Math.round(input.preSeed as number);
    if (input.status === 'checked_in') payload.checkedInAt = serverTimestamp();
    if (input.status === 'waitlist' && input.waitlistOrder) {
      payload.waitlistOrder = input.waitlistOrder;
    }
    const batch = writeBatch(db);
    batch.set(doc(db, 'tournaments', input.tournamentId, 'participants', participantId), payload);
    await batch.commit();
    return participantId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function setParticipantStatus(
  tournamentId: string,
  participantId: string,
  status: ParticipantStatus,
  allParticipants?: ParticipantDoc[],
): Promise<void> {
  const path = `tournaments/${tournamentId}/participants/${participantId}`;
  try {
    const batch = writeBatch(db);
    const ref = doc(db, 'tournaments', tournamentId, 'participants', participantId);
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (status === 'checked_in') {
      payload.checkedInAt = serverTimestamp();
    }
    batch.update(ref, payload);

    // Promotion automatique depuis la liste d'attente si un inscrit se désinscrit ou est disqualifié
    if ((status === 'withdrawn' || status === 'disqualified') && allParticipants) {
      const next = pickNextWaitlistCandidate(
        allParticipants.filter((p) => p.id !== participantId),
      );
      if (next) {
        batch.update(doc(db, 'tournaments', tournamentId, 'participants', next.id), {
          status: 'registered',
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeParticipantByOrganizer(
  tournamentId: string,
  participantId: string,
): Promise<void> {
  const path = `tournaments/${tournamentId}/participants/${participantId}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId, 'participants', participantId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Génération & progression atomique du tableau à élimination directe ---

export async function launchSingleEliminationTournament(input: {
  tournamentId: string;
  confirmedParticipants: ParticipantDoc[];
  hasThirdPlace: boolean;
  seedingMode: 'competitive' | 'direct';
}): Promise<BracketMatch[]> {
  const path = `tournaments/${input.tournamentId}/matches`;
  const competitionList: CompetitionParticipant[] = input.confirmedParticipants.map((p) => ({
    id: p.id,
    name: p.displayName,
    skillRating: p.skillRating,
    preSeed: p.hasPreSeed && typeof p.preSeed === 'number' ? p.preSeed : null,
    locked: p.locked,
  }));

  const bracket = generateSingleEliminationBracket(competitionList, {
    seedingMode: input.seedingMode,
    hasThirdPlace: input.hasThirdPlace,
  });

  try {
    const batch = writeBatch(db);
    // Mettre à jour les seeds calculés
    bracket.forEach((m) => {
      if (m.round === 1 && m.sideA) {
        batch.update(doc(db, 'tournaments', input.tournamentId, 'participants', m.sideA.id), {
          seed: m.sideA.seed,
          updatedAt: serverTimestamp(),
        });
      }
      if (m.round === 1 && m.sideB) {
        batch.update(doc(db, 'tournaments', input.tournamentId, 'participants', m.sideB.id), {
          seed: m.sideB.seed,
          updatedAt: serverTimestamp(),
        });
      }
    });

    for (const match of bracket) {
      batch.set(
        doc(db, 'tournaments', input.tournamentId, 'matches', match.id),
        bracketMatchToPayload(input.tournamentId, match),
      );
    }

    batch.update(doc(db, 'tournaments', input.tournamentId), {
      status: 'running' as TournamentStatus,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return bracket;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordMatchResultAndAdvance(input: {
  tournamentId: string;
  currentMatches: PersistedMatchDoc[];
  matchId: string;
  winnerId: string;
  scoreA: number;
  scoreB: number;
  logMessage?: string;
  forfeitWinnerId?: string;
}): Promise<void> {
  const path = `tournaments/${input.tournamentId}/matches/${input.matchId}`;
  const currentBracket = persistedMatchesToBracket(input.currentMatches);
  const updatedBracket = advanceDemoBracketMatch(
    currentBracket,
    input.matchId,
    input.winnerId,
    input.scoreA,
    input.scoreB,
  );

  try {
    const batch = writeBatch(db);
    const oldById = new Map(currentBracket.map((m) => [m.id, m]));
    const oldDocById = new Map(input.currentMatches.map((m) => [m.id, m]));
    for (const updated of updatedBracket) {
      const prev = oldById.get(updated.id);
      const prevDoc = oldDocById.get(updated.id);
      const isTarget = updated.id === input.matchId;
      const changed =
        isTarget ||
        !prev ||
        prev.state !== updated.state ||
        prev.winnerId !== updated.winnerId ||
        prev.scoreA !== updated.scoreA ||
        prev.scoreB !== updated.scoreB ||
        prev.sideA?.id !== updated.sideA?.id ||
        prev.sideB?.id !== updated.sideB?.id;
      if (!changed) continue;

      const payload = bracketMatchToPayload(input.tournamentId, updated);
      // Conserver les métadonnées de salon existantes
      if (prevDoc) {
        if (prevDoc.stageId) payload.stageId = prevDoc.stageId;
        if (prevDoc.readyA !== undefined) payload.readyA = prevDoc.readyA;
        if (prevDoc.readyB !== undefined) payload.readyB = prevDoc.readyB;
        if (prevDoc.gameCode) payload.gameCode = prevDoc.gameCode;
        if (prevDoc.scheduledAtUtc) payload.scheduledAtUtc = Timestamp.fromDate(prevDoc.scheduledAtUtc);
        if (prevDoc.lobbyDeadlineUtc) payload.lobbyDeadlineUtc = Timestamp.fromDate(prevDoc.lobbyDeadlineUtc);
        if (prevDoc.vetoEnabled !== undefined) payload.vetoEnabled = prevDoc.vetoEnabled;
        if (prevDoc.vetoPool) payload.vetoPool = prevDoc.vetoPool;
        if (prevDoc.vetoBans) payload.vetoBans = prevDoc.vetoBans;
        if (prevDoc.vetoTurn) payload.vetoTurn = prevDoc.vetoTurn;
        if (prevDoc.vetoComplete !== undefined) payload.vetoComplete = prevDoc.vetoComplete;
        if (prevDoc.resolutionLog) payload.resolutionLog = prevDoc.resolutionLog;
        if (prevDoc.bracketSide) payload.bracketSide = prevDoc.bracketSide;
        if (prevDoc.groupIndex !== undefined) payload.groupIndex = prevDoc.groupIndex;
        if (prevDoc.matchRole) payload.matchRole = prevDoc.matchRole;
      }
      if (isTarget) {
        delete payload.disputeReason;
        payload.adminInterventionNeeded = false;
        if (input.forfeitWinnerId) {
          payload.forfeitWinnerId = input.forfeitWinnerId;
        }
        if (input.logMessage) {
          payload.resolutionLog = appendLogEntry(prevDoc?.resolutionLog, input.logMessage);
        }
      }

      batch.set(
        doc(db, 'tournaments', input.tournamentId, 'matches', updated.id),
        payload,
      );
    }

    // Clôturer automatiquement le tournoi si la vraie finale (ou la grande finale / phase finale) est terminée
    const hasPlayoffStage = input.currentMatches.some((m) => m.stageId === 'playoffs');
    const completionCandidates = updatedBracket.filter((m) => {
      const prevDoc = oldDocById.get(m.id);
      if (hasPlayoffStage && prevDoc?.stageId !== 'playoffs') return false;
      const side = prevDoc?.bracketSide;
      if (side === 'round_robin' || side === 'swiss' || side === 'group') return false;
      return true;
    });
    const finalMatch = completionCandidates.find((m) => {
      const prevDoc = oldDocById.get(m.id);
      if (m.isThirdPlace || m.nextMatchId) return false;
      return !prevDoc?.bracketSide || prevDoc.bracketSide === 'grand_final';
    });
    const thirdMatch = completionCandidates.find((m) => m.isThirdPlace);
    const finalDone = finalMatch?.state === 'completed' && Boolean(finalMatch.winnerId);
    const thirdDone = !thirdMatch || thirdMatch.state === 'completed';

    if (finalDone && thirdDone && finalMatch) {
      const championName =
        finalMatch.sideA?.id === finalMatch.winnerId
          ? finalMatch.sideA?.name
          : finalMatch.sideB?.name;
      const updatePayload: Record<string, unknown> = {
        status: 'completed' as TournamentStatus,
        updatedAt: serverTimestamp(),
      };
      if (championName) updatePayload.championName = championName.slice(0, 80);
      batch.update(doc(db, 'tournaments', input.tournamentId), updatePayload);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
