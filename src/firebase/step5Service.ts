import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import {
  DEFAULT_LADDER_K,
  INITIAL_LADDER_ELO,
  computeEloMatch,
  prepareSeasonResetEntries,
  sortLadderEntries,
  type LadderEntry,
} from '../domain/ladders';
import {
  computeSpaceStats,
  serializeSponsorLine,
  type SpaceSponsor,
  type SpaceStatsSummary,
} from '../domain/stats';
import type {
  LadderDoc,
  LadderMatchDoc,
  ParticipantDoc,
  PersistedMatchDoc,
  TournamentDoc,
} from '../domain/types';

function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${random}`;
}

function toJsDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

function mapLadderDoc(id: string, data: Record<string, unknown>): LadderDoc {
  return {
    id,
    spaceId: String(data.spaceId ?? ''),
    gameId: String(data.gameId ?? ''),
    name: String(data.name ?? ''),
    season: String(data.season ?? 'Saison 1'),
    initialElo: Number(data.initialElo ?? INITIAL_LADDER_ELO),
    kFactor: Number(data.kFactor ?? DEFAULT_LADDER_K),
    status: data.status === 'archived' ? 'archived' : 'active',
    historySeasons: Array.isArray(data.historySeasons)
      ? data.historySeasons.filter((s): s is string => typeof s === 'string')
      : [],
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapLadderEntry(id: string, data: Record<string, unknown>): LadderEntry {
  return {
    id,
    ladderId: String(data.ladderId ?? ''),
    userId: String(data.userId ?? id),
    displayName: String(data.displayName ?? ''),
    elo: Number(data.elo ?? INITIAL_LADDER_ELO),
    wins: Number(data.wins ?? 0),
    losses: Number(data.losses ?? 0),
    streak: Number(data.streak ?? 0),
    season: String(data.season ?? 'Saison 1'),
    peakElo: Number(data.peakElo ?? INITIAL_LADDER_ELO),
    updatedAt: data.updatedAt ? toJsDate(data.updatedAt) : undefined,
  };
}

function mapLadderMatch(id: string, data: Record<string, unknown>): LadderMatchDoc {
  return {
    id,
    ladderId: String(data.ladderId ?? ''),
    playerAId: String(data.playerAId ?? ''),
    playerAName: String(data.playerAName ?? ''),
    playerBId: String(data.playerBId ?? ''),
    playerBName: String(data.playerBName ?? ''),
    winner: data.winner === 'A' || data.winner === 'B' ? data.winner : 'draw',
    deltaA: Number(data.deltaA ?? 0),
    deltaB: Number(data.deltaB ?? 0),
    season: String(data.season ?? 'Saison 1'),
    createdAt: data.createdAt ? toJsDate(data.createdAt) : undefined,
  };
}

// --- Ladders (Classements permanents) ---

export async function listActiveLadders(): Promise<LadderDoc[]> {
  const path = 'ladders';
  try {
    const q = query(collection(db, path), where('status', '==', 'active'), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapLadderDoc(d.id, d.data()))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLadder(input: {
  spaceId: string;
  gameId: string;
  name: string;
  season: string;
}): Promise<string> {
  const ladderId = makeId('ld');
  const path = `ladders/${ladderId}`;
  try {
    await setDoc(doc(db, 'ladders', ladderId), {
      spaceId: input.spaceId,
      gameId: input.gameId,
      name: input.name.trim().slice(0, 80),
      season: input.season.trim().slice(0, 40) || 'Saison 1',
      initialElo: INITIAL_LADDER_ELO,
      kFactor: DEFAULT_LADDER_K,
      status: 'active',
      historySeasons: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ladderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeLadderEntries(
  ladderId: string,
  onData: (entries: LadderEntry[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `ladders/${ladderId}/entries`;
  const q = query(collection(db, path), where('ladderId', '==', ladderId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapLadderEntry(d.id, d.data()));
      onData(sortLadderEntries(list));
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeLadderMatches(
  ladderId: string,
  onData: (matches: LadderMatchDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `ladders/${ladderId}/matches`;
  const q = query(collection(db, path), where('ladderId', '==', ladderId), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapLadderMatch(d.id, d.data()))
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      onData(list);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function joinLadder(input: {
  ladder: LadderDoc;
  userId: string;
  displayName: string;
}): Promise<void> {
  const path = `ladders/${input.ladder.id}/entries/${input.userId}`;
  try {
    await setDoc(doc(db, 'ladders', input.ladder.id, 'entries', input.userId), {
      ladderId: input.ladder.id,
      userId: input.userId,
      displayName: input.displayName.trim().slice(0, 60) || 'Joueur',
      elo: input.ladder.initialElo,
      wins: 0,
      losses: 0,
      streak: 0,
      season: input.ladder.season,
      peakElo: input.ladder.initialElo,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordLadderMatchResult(input: {
  ladder: LadderDoc;
  entryA: LadderEntry;
  entryB: LadderEntry;
  winner: 'A' | 'B' | 'draw';
}): Promise<void> {
  const { ladder, entryA, entryB, winner } = input;
  const elo = computeEloMatch(entryA.elo, entryB.elo, winner, ladder.kFactor);
  const matchId = makeId('lm');
  const path = `ladders/${ladder.id}/matches/${matchId}`;

  const nextStreakA =
    winner === 'A'
      ? Math.max(1, entryA.streak + 1)
      : winner === 'B'
        ? Math.min(-1, entryA.streak - 1)
        : 0;
  const nextStreakB =
    winner === 'B'
      ? Math.max(1, entryB.streak + 1)
      : winner === 'A'
        ? Math.min(-1, entryB.streak - 1)
        : 0;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'ladders', ladder.id, 'matches', matchId), {
      ladderId: ladder.id,
      playerAId: entryA.id,
      playerAName: entryA.displayName.slice(0, 60),
      playerBId: entryB.id,
      playerBName: entryB.displayName.slice(0, 60),
      winner,
      deltaA: elo.deltaA,
      deltaB: elo.deltaB,
      season: ladder.season,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'ladders', ladder.id, 'entries', entryA.id), {
      elo: elo.newRatingA,
      wins: winner === 'A' ? entryA.wins + 1 : entryA.wins,
      losses: winner === 'B' ? entryA.losses + 1 : entryA.losses,
      streak: nextStreakA,
      peakElo: Math.max(entryA.peakElo, elo.newRatingA),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'ladders', ladder.id, 'entries', entryB.id), {
      elo: elo.newRatingB,
      wins: winner === 'B' ? entryB.wins + 1 : entryB.wins,
      losses: winner === 'A' ? entryB.losses + 1 : entryB.losses,
      streak: nextStreakB,
      peakElo: Math.max(entryB.peakElo, elo.newRatingB),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetLadderSeason(input: {
  ladder: LadderDoc;
  entries: LadderEntry[];
  nextSeason: string;
}): Promise<void> {
  const { ladder, entries, nextSeason } = input;
  const cleanNext = nextSeason.trim().slice(0, 40);
  if (cleanNext.length < 2) return;
  const path = `ladders/${ladder.id}`;
  const archiveLabel = `${ladder.season} (${entries.length} j.)`.slice(0, 60);
  const history = [...(ladder.historySeasons ?? []), archiveLabel].slice(-30);
  const resetEntries = prepareSeasonResetEntries(entries, cleanNext, ladder.initialElo);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'ladders', ladder.id), {
      season: cleanNext,
      historySeasons: history,
      updatedAt: serverTimestamp(),
    });
    for (const entry of resetEntries) {
      batch.update(doc(db, 'ladders', ladder.id, 'entries', entry.id), {
        elo: entry.elo,
        wins: entry.wins,
        losses: entry.losses,
        streak: entry.streak,
        peakElo: entry.peakElo,
        season: entry.season,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Space appearance, sponsors & statistics ---

export async function updateSpaceThemeAndSponsors(input: {
  spaceId: string;
  primaryColor: string;
  accentColor: string;
  sponsors: SpaceSponsor[];
}): Promise<void> {
  const path = `spaces/${input.spaceId}`;
  try {
    await updateDoc(doc(db, 'spaces', input.spaceId), {
      primaryColor: input.primaryColor,
      accentColor: input.accentColor,
      sponsors: input.sponsors.slice(0, 12).map(serializeSponsorLine),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSpaceStats(tournaments: TournamentDoc[]): Promise<SpaceStatsSummary> {
  const participantsLists: ParticipantDoc[][] = [];
  const matchesLists: PersistedMatchDoc[][] = [];

  for (const t of tournaments.slice(0, 20)) {
    try {
      const pSnap = await getDocs(
        query(
          collection(db, 'tournaments', t.id, 'participants'),
          where('tournamentId', '==', t.id),
          limit(200),
        ),
      );
      participantsLists.push(
        pSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            tournamentId: String(data.tournamentId ?? t.id),
            userId: String(data.userId ?? d.id),
            displayName: String(data.displayName ?? ''),
            status: (data.status as ParticipantDoc['status']) ?? 'registered',
            hasPreSeed: Boolean(data.hasPreSeed),
            locked: Boolean(data.locked),
            skillRating: Number(data.skillRating ?? 1000),
          };
        }),
      );

      const mSnap = await getDocs(
        query(
          collection(db, 'tournaments', t.id, 'matches'),
          where('tournamentId', '==', t.id),
          limit(200),
        ),
      );
      matchesLists.push(
        mSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            tournamentId: String(data.tournamentId ?? t.id),
            stageId: String(data.stageId ?? 'main'),
            round: Number(data.round ?? 1),
            position: Number(data.position ?? 0),
            bestOf: Number(data.bestOf ?? 1),
            state: (data.state as PersistedMatchDoc['state']) ?? 'waiting',
            scoreA: Number(data.scoreA ?? 0),
            scoreB: Number(data.scoreB ?? 0),
            isBye: Boolean(data.isBye),
            forfeitWinnerId:
              typeof data.forfeitWinnerId === 'string' ? data.forfeitWinnerId : undefined,
          };
        }),
      );
    } catch {
      participantsLists.push([]);
      matchesLists.push([]);
    }
  }

  return computeSpaceStats(tournaments, participantsLists, matchesLists);
}

// --- Contact Organisateurs ---

export async function submitOrganizerContact(input: {
  authorId: string;
  senderName: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const messageId = makeId('ct');
  const path = `contactMessages/${messageId}`;
  try {
    await setDoc(doc(db, 'contactMessages', messageId), {
      authorId: input.authorId,
      senderName: input.senderName.trim().slice(0, 80),
      email: input.email.trim().slice(0, 254),
      subject: input.subject.trim().slice(0, 120),
      message: input.message.trim().slice(0, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
