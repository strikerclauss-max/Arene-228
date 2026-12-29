import { reconcileMatchReports, resolveMatchCheckIn } from './competition';
import type {
  CheckInOutcome,
  MatchReportDoc,
  MatchState,
  PersistedMatchDoc,
  ReportResolution,
} from './types';

export const AUTO_VALIDATE_MINUTES = 10;
export const DEFAULT_LOBBY_TIMEOUT_MINUTES = 10;
export const MAX_RESOLUTION_LOG_ENTRIES = 30;

export const GAME_VETO_POOLS: Record<string, readonly string[]> = {
  valorant: ['Ascent', 'Bind', 'Haven', 'Lotus', 'Sunset'],
  'rocket-league': ['DFH Stadium', 'Mannfield', 'Champions Field', 'Utopia Coliseum', 'Urban Central'],
  'cod-mobile': ['Raid', 'Standoff', 'Firing Range', 'Summit', 'Terminal'],
  'street-fighter-6': ['Training Room', 'Genbu Temple', 'Fête Foraine', 'Carrier Byron Taylor', 'Suval’hal Arena'],
  'tekken-8': ['Arena', 'Urban Square', 'Yakushima', 'Rebel Hangar', 'Coliseum'],
  'smash-ultimate': ['Battlefield', 'Final Destination', 'Pokémon Stadium 2', 'Smashville', 'Town and City'],
  efootball: ['Domicile A', 'Domicile B', 'Terrain neutre'],
  'ea-fc': ['Domicile A', 'Domicile B', 'Terrain neutre'],
};

export function getDefaultVetoPool(gameId: string): string[] {
  const pool = GAME_VETO_POOLS[gameId];
  return pool ? [...pool] : ['Carte 1', 'Carte 2', 'Carte 3'];
}

export function isSafeProofUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 300) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function computeReadyTransition(
  currentState: MatchState,
  readyA: boolean,
  readyB: boolean,
): MatchState {
  if (currentState === 'ready' && readyA && readyB) {
    return 'ongoing';
  }
  return currentState;
}

export function evaluateLobbyExpiration(
  readyA: boolean,
  readyB: boolean,
  deadlineUtc: Date | undefined,
  now: Date = new Date(),
): { expired: boolean; outcome: CheckInOutcome | null } {
  if (!deadlineUtc || now.getTime() < deadlineUtc.getTime()) {
    return { expired: false, outcome: null };
  }
  return { expired: true, outcome: resolveMatchCheckIn(readyA, readyB) };
}

export interface VetoStepResult {
  valid: boolean;
  error?: string;
  nextBans: string[];
  nextTurn: 'A' | 'B';
  complete: boolean;
  remaining: string[];
}

export function parseVetoBanEntry(entry: string): { side: 'A' | 'B' | null; item: string } {
  if (entry.startsWith('A:') || entry.startsWith('B:')) {
    return { side: entry[0] as 'A' | 'B', item: entry.slice(2) };
  }
  return { side: null, item: entry };
}

export function getRemainingVetoItems(pool: readonly string[], bans: readonly string[]): string[] {
  const banned = new Set(bans.map((b) => parseVetoBanEntry(b).item));
  return pool.filter((item) => !banned.has(item));
}

export function applyVetoBan(input: {
  pool: readonly string[];
  bans: readonly string[];
  turn: 'A' | 'B';
  actorSide: 'A' | 'B';
  item: string;
}): VetoStepResult {
  const remainingBefore = getRemainingVetoItems(input.pool, input.bans);
  if (remainingBefore.length <= 1) {
    return {
      valid: false,
      error: 'Le veto est déjà terminé.',
      nextBans: [...input.bans],
      nextTurn: input.turn,
      complete: true,
      remaining: remainingBefore,
    };
  }
  if (input.actorSide !== input.turn) {
    return {
      valid: false,
      error: `C’est au camp ${input.turn} de bannir.`,
      nextBans: [...input.bans],
      nextTurn: input.turn,
      complete: false,
      remaining: remainingBefore,
    };
  }
  if (!remainingBefore.includes(input.item)) {
    return {
      valid: false,
      error: 'Ce choix n’est plus disponible.',
      nextBans: [...input.bans],
      nextTurn: input.turn,
      complete: false,
      remaining: remainingBefore,
    };
  }

  const nextBans = [...input.bans, `${input.actorSide}:${input.item}`];
  const remaining = getRemainingVetoItems(input.pool, nextBans);
  return {
    valid: true,
    nextBans,
    nextTurn: input.turn === 'A' ? 'B' : 'A',
    complete: remaining.length <= 1,
    remaining,
  };
}

export type LiveReportOutcome =
  | { kind: 'none' }
  | { kind: 'awaiting_opponent'; submittedBy: 'A' | 'B'; remainingMs: number; report: MatchReportDoc }
  | { kind: 'auto_validate_ready'; submittedBy: 'A' | 'B'; report: MatchReportDoc }
  | { kind: 'validated'; scoreA: number; scoreB: number; winnerId: string }
  | { kind: 'dispute'; reason: string };

/**
 * Récupère la dernière déclaration soumise par chaque camp (A et B) et évalue l'état courant.
 */
export function evaluateMatchReports(
  reports: readonly MatchReportDoc[],
  autoValidateAtUtc?: Date,
  now: Date = new Date(),
  fallbackMinutes: number = AUTO_VALIDATE_MINUTES,
): LiveReportOutcome {
  let latestA: MatchReportDoc | null = null;
  let latestB: MatchReportDoc | null = null;

  for (const r of reports) {
    const t = r.createdAt?.getTime() ?? 0;
    if (r.side === 'A') {
      if (!latestA || t >= (latestA.createdAt?.getTime() ?? 0)) latestA = r;
    } else if (!latestB || t >= (latestB.createdAt?.getTime() ?? 0)) {
      latestB = r;
    }
  }

  if (!latestA && !latestB) {
    return { kind: 'none' };
  }

  const resolution: ReportResolution = reconcileMatchReports(latestA, latestB);
  if (resolution.status === 'validated') {
    return {
      kind: 'validated',
      scoreA: resolution.scoreA,
      scoreB: resolution.scoreB,
      winnerId: resolution.winnerId,
    };
  }
  if (resolution.status === 'dispute') {
    return { kind: 'dispute', reason: resolution.reason };
  }

  const single = (latestA ?? latestB) as MatchReportDoc;
  const deadlineMs =
    autoValidateAtUtc?.getTime() ??
    (single.createdAt ? single.createdAt.getTime() + fallbackMinutes * 60_000 : now.getTime() + fallbackMinutes * 60_000);
  const remainingMs = Math.max(0, deadlineMs - now.getTime());

  if (remainingMs <= 0) {
    return { kind: 'auto_validate_ready', submittedBy: single.side, report: single };
  }

  return {
    kind: 'awaiting_opponent',
    submittedBy: single.side,
    remainingMs,
    report: single,
  };
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function appendLogEntry(
  existing: readonly string[] | undefined,
  message: string,
  now: Date = new Date(),
): string[] {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const entry = `${hh}:${mm} — ${message.trim()}`.slice(0, 180);
  const next = [...(existing ?? []), entry];
  return next.slice(-MAX_RESOLUTION_LOG_ENTRIES);
}

/**
 * Trie les rencontres pour la salle de régie organisateur :
 * litiges et interventions admin toujours en tête.
 */
export function prioritizeControlRoomMatches(
  matches: readonly PersistedMatchDoc[],
): PersistedMatchDoc[] {
  const weight = (m: PersistedMatchDoc): number => {
    if (m.state === 'dispute') return 0;
    if (m.adminInterventionNeeded) return 1;
    if (m.state === 'ongoing') return 2;
    if (m.state === 'ready') return 3;
    if (m.state === 'waiting') return 4;
    if (m.state === 'completed' && !m.isBye) return 5;
    if (m.state === 'cancelled') return 6;
    return 7;
  };
  return [...matches]
    .filter((m) => !m.isBye)
    .sort((a, b) => {
      const diff = weight(a) - weight(b);
      if (diff !== 0) return diff;
      if (a.round !== b.round) return a.round - b.round;
      return a.position - b.position;
    });
}
