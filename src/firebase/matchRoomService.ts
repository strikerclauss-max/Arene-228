import {
  addDoc,
  collection,
  deleteDoc,
  doc,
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
  appendLogEntry,
  applyVetoBan,
  AUTO_VALIDATE_MINUTES,
  computeReadyTransition,
  evaluateLobbyExpiration,
  isSafeProofUrl,
} from '../domain/matchRoom';
import { reconcileMatchReports } from '../domain/competition';
import type {
  MatchMessageDoc,
  MatchReportDoc,
  PersistedMatchDoc,
  TicketDoc,
  TicketStatus,
} from '../domain/types';

function toJsDate(value: unknown): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return undefined;
}

// --- Temps réel : déclarations & messages ---

export function subscribeMatchReports(
  tournamentId: string,
  matchId: string,
  onData: (reports: MatchReportDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `tournaments/${tournamentId}/matches/${matchId}/reports`;
  const q = query(
    collection(db, path),
    where('tournamentId', '==', tournamentId),
    limit(40),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            tournamentId: String(data.tournamentId ?? tournamentId),
            matchId: String(data.matchId ?? matchId),
            authorId: String(data.authorId ?? ''),
            side: (data.side === 'B' ? 'B' : 'A') as 'A' | 'B',
            scoreA: Number(data.scoreA ?? 0),
            scoreB: Number(data.scoreB ?? 0),
            claimedWinnerId: String(data.claimedWinnerId ?? ''),
            proofUrl: typeof data.proofUrl === 'string' ? data.proofUrl : undefined,
            note: typeof data.note === 'string' ? data.note : undefined,
            createdAt: toJsDate(data.createdAt),
          };
        })
        .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
      onData(rows);
    },
    (error) => {
      onError(error);
    },
  );
}

export function subscribeMatchMessages(
  tournamentId: string,
  matchId: string,
  onData: (messages: MatchMessageDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const path = `tournaments/${tournamentId}/matches/${matchId}/messages`;
  const q = query(
    collection(db, path),
    where('tournamentId', '==', tournamentId),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            tournamentId: String(data.tournamentId ?? tournamentId),
            matchId: String(data.matchId ?? matchId),
            authorId: String(data.authorId ?? ''),
            authorName: String(data.authorName ?? ''),
            authorRole:
              data.authorRole === 'organizer' || data.authorRole === 'system'
                ? data.authorRole
                : 'player',
            body: String(data.body ?? ''),
            createdAt: toJsDate(data.createdAt),
          } as MatchMessageDoc;
        })
        .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
      onData(rows);
    },
    (error) => {
      onError(error);
    },
  );
}

export function subscribeSpaceTickets(
  spaceId: string,
  tournamentId: string | undefined,
  onData: (tickets: TicketDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'tickets'),
    where('spaceId', '==', spaceId),
    limit(80),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            spaceId: String(data.spaceId ?? spaceId),
            tournamentId: typeof data.tournamentId === 'string' ? data.tournamentId : undefined,
            matchId: typeof data.matchId === 'string' ? data.matchId : undefined,
            authorId: String(data.authorId ?? ''),
            assigneeId: typeof data.assigneeId === 'string' ? data.assigneeId : undefined,
            subject: String(data.subject ?? ''),
            body: String(data.body ?? ''),
            status: (data.status as TicketStatus) ?? 'open',
            createdAt: toJsDate(data.createdAt),
            updatedAt: toJsDate(data.updatedAt),
          } as TicketDoc;
        })
        .filter((t) => !tournamentId || !t.tournamentId || t.tournamentId === tournamentId)
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      onData(rows);
    },
    (error) => {
      onError(error);
    },
  );
}

// --- Actions de salon ---

export async function markSideReady(input: {
  tournamentId: string;
  match: PersistedMatchDoc;
  side: 'A' | 'B';
}): Promise<void> {
  const path = `tournaments/${input.tournamentId}/matches/${input.match.id}`;
  const nextReadyA = input.side === 'A' ? true : Boolean(input.match.readyA);
  const nextReadyB = input.side === 'B' ? true : Boolean(input.match.readyB);
  const nextState = computeReadyTransition(input.match.state, nextReadyA, nextReadyB);

  try {
    await updateDoc(doc(db, path), {
      readyA: nextReadyA,
      readyB: nextReadyB,
      state: nextState,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateGameCode(
  tournamentId: string,
  matchId: string,
  gameCode: string,
): Promise<void> {
  const path = `tournaments/${tournamentId}/matches/${matchId}`;
  try {
    await updateDoc(doc(db, path), {
      gameCode: gameCode.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function configureMatchVeto(input: {
  tournamentId: string;
  matchId: string;
  pool: string[];
}): Promise<void> {
  const cleanPool = input.pool
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 15);
  if (cleanPool.length < 2) {
    throw new Error('Ajoutez au moins 2 choix pour activer le veto.');
  }
  const path = `tournaments/${input.tournamentId}/matches/${input.matchId}`;
  try {
    await updateDoc(doc(db, path), {
      vetoEnabled: true,
      vetoPool: cleanPool,
      vetoBans: [],
      vetoTurn: 'A',
      vetoComplete: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitMatchVetoBan(input: {
  tournamentId: string;
  match: PersistedMatchDoc;
  actorSide: 'A' | 'B';
  item: string;
}): Promise<void> {
  const pool = input.match.vetoPool ?? [];
  const bans = input.match.vetoBans ?? [];
  const turn = input.match.vetoTurn ?? 'A';
  const result = applyVetoBan({ pool, bans, turn, actorSide: input.actorSide, item: input.item });
  if (!result.valid) {
    throw new Error(result.error ?? 'Action de veto impossible.');
  }
  const path = `tournaments/${input.tournamentId}/matches/${input.match.id}`;
  try {
    await updateDoc(doc(db, path), {
      vetoBans: result.nextBans,
      vetoTurn: result.nextTurn,
      vetoComplete: result.complete,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendMatchMessage(input: {
  tournamentId: string;
  matchId: string;
  authorId: string;
  authorName: string;
  authorRole: 'player' | 'organizer' | 'system';
  body: string;
}): Promise<void> {
  const body = input.body.trim();
  if (!body) return;
  const path = `tournaments/${input.tournamentId}/matches/${input.matchId}/messages`;
  try {
    await addDoc(collection(db, path), {
      tournamentId: input.tournamentId,
      matchId: input.matchId,
      authorId: input.authorId,
      authorName: input.authorName.trim().slice(0, 60) || 'Membre',
      authorRole: input.authorRole,
      body: body.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMatchMessage(
  tournamentId: string,
  matchId: string,
  messageId: string,
): Promise<void> {
  const path = `tournaments/${tournamentId}/matches/${matchId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitMatchReport(input: {
  tournamentId: string;
  match: PersistedMatchDoc;
  existingReports: MatchReportDoc[];
  authorId: string;
  side: 'A' | 'B';
  scoreA: number;
  scoreB: number;
  claimedWinnerId: string;
  proofUrl?: string;
  note?: string;
}): Promise<'awaiting_opponent' | 'matched' | 'dispute'> {
  const proof = (input.proofUrl ?? '').trim();
  if (!isSafeProofUrl(proof)) {
    throw new Error('Le lien de preuve doit commencer par https://.');
  }

  const reportCol = `tournaments/${input.tournamentId}/matches/${input.match.id}/reports`;
  const matchPath = `tournaments/${input.tournamentId}/matches/${input.match.id}`;

  const otherReports = input.existingReports.filter((r) => r.side !== input.side);
  const latestOther =
    otherReports.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))[0] ??
    null;

  const newReportInput = {
    authorId: input.authorId,
    side: input.side,
    scoreA: input.scoreA,
    scoreB: input.scoreB,
    claimedWinnerId: input.claimedWinnerId,
  };

  const reportA = input.side === 'A' ? newReportInput : latestOther;
  const reportB = input.side === 'B' ? newReportInput : latestOther;
  const reconciliation = reconcileMatchReports(reportA, reportB);

  try {
    const batch = writeBatch(db);
    const reportRef = doc(collection(db, reportCol));
    const reportPayload: Record<string, unknown> = {
      tournamentId: input.tournamentId,
      matchId: input.match.id,
      authorId: input.authorId,
      side: input.side,
      scoreA: input.scoreA,
      scoreB: input.scoreB,
      claimedWinnerId: input.claimedWinnerId,
      createdAt: serverTimestamp(),
    };
    if (proof) reportPayload.proofUrl = proof.slice(0, 300);
    if (input.note?.trim()) reportPayload.note = input.note.trim().slice(0, 300);
    batch.set(reportRef, reportPayload);

    if (reconciliation.status === 'dispute') {
      batch.update(doc(db, matchPath), {
        state: 'dispute',
        disputeReason: reconciliation.reason.slice(0, 240),
        adminInterventionNeeded: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return 'dispute';
    }

    if (reconciliation.status === 'awaiting_opponent') {
      const deadline = new Date(Date.now() + AUTO_VALIDATE_MINUTES * 60_000);
      batch.update(doc(db, matchPath), {
        firstReportSide: input.side,
        autoValidateAtUtc: Timestamp.fromDate(deadline),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return 'awaiting_opponent';
    }

    await batch.commit();
    return 'matched';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, matchPath);
  }
}

export async function callAdminForMatch(input: {
  spaceId: string;
  tournamentId: string;
  matchId: string;
  authorId: string;
  matchLabel: string;
  reason: string;
  isMatchParticipant: boolean;
  existingLog?: string[];
}): Promise<void> {
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 8) {
    throw new Error('Précisez votre demande en au moins 8 caractères.');
  }

  try {
    const batch = writeBatch(db);
    const ticketRef = doc(collection(db, 'tickets'));
    batch.set(ticketRef, {
      spaceId: input.spaceId,
      tournamentId: input.tournamentId,
      matchId: input.matchId,
      authorId: input.authorId,
      subject: `Appel admin · ${input.matchLabel}`.slice(0, 120),
      body: cleanReason.slice(0, 1500),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (input.isMatchParticipant) {
      batch.update(doc(db, 'tournaments', input.tournamentId, 'matches', input.matchId), {
        adminInterventionNeeded: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'tickets');
  }
}

export async function updateTicketStatus(
  ticketId: string,
  status: TicketStatus,
  assigneeId?: string,
): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (assigneeId) payload.assigneeId = assigneeId;
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Outils organisateur ---

export async function rescheduleMatch(
  tournamentId: string,
  match: PersistedMatchDoc,
  scheduledAtUtc: Date,
  lobbyMinutes: number = 10,
): Promise<void> {
  const path = `tournaments/${tournamentId}/matches/${match.id}`;
  const lobbyDeadline = new Date(scheduledAtUtc.getTime() + lobbyMinutes * 60_000);
  try {
    await updateDoc(doc(db, path), {
      scheduledAtUtc: Timestamp.fromDate(scheduledAtUtc),
      lobbyDeadlineUtc: Timestamp.fromDate(lobbyDeadline),
      resolutionLog: appendLogEntry(
        match.resolutionLog,
        `Horaire reprogrammé au ${scheduledAtUtc.toLocaleString('fr-FR')}.`,
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function swapMatchSides(
  tournamentId: string,
  match: PersistedMatchDoc,
): Promise<void> {
  if (!match.sideAId && !match.sideBId) return;
  const path = `tournaments/${tournamentId}/matches/${match.id}`;
  try {
    await updateDoc(doc(db, path), {
      sideAId: match.sideBId ?? '',
      sideAName: match.sideBName ?? '',
      sideASeed: match.sideBSeed ?? 1,
      sideBId: match.sideAId ?? '',
      sideBName: match.sideAName ?? '',
      sideBSeed: match.sideASeed ?? 1,
      readyA: Boolean(match.readyB),
      readyB: Boolean(match.readyA),
      resolutionLog: appendLogEntry(match.resolutionLog, 'Camps A et B inversés par l’organisateur.'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function flagDoubleAbsence(
  tournamentId: string,
  match: PersistedMatchDoc,
): Promise<void> {
  const check = evaluateLobbyExpiration(
    Boolean(match.readyA),
    Boolean(match.readyB),
    match.lobbyDeadlineUtc ?? new Date(Date.now() - 1000),
  );
  if (check.outcome?.status !== 'admin_needed') return;
  const path = `tournaments/${tournamentId}/matches/${match.id}`;
  try {
    await updateDoc(doc(db, path), {
      adminInterventionNeeded: true,
      disputeReason: check.outcome.reason,
      resolutionLog: appendLogEntry(match.resolutionLog, check.outcome.reason),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
