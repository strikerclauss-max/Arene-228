import type { ParticipantDoc } from './types';

export const MAX_SEEDING_UNDO = 10;

export interface SeedingEntry {
  id: string;
  displayName: string;
  skillRating: number;
  hasPreSeed: boolean;
  preSeed: number | null;
  locked: boolean;
  seed: number;
}

export interface SeedingHistory {
  current: SeedingEntry[];
  past: SeedingEntry[][];
}

export function participantDocsToSeedingEntries(docs: readonly ParticipantDoc[]): SeedingEntry[] {
  return docs
    .filter((d) => d.status !== 'withdrawn' && d.status !== 'disqualified')
    .map((d, index) => ({
      id: d.id,
      displayName: d.displayName,
      skillRating: d.skillRating,
      hasPreSeed: Boolean(d.hasPreSeed && typeof d.preSeed === 'number'),
      preSeed: d.hasPreSeed && typeof d.preSeed === 'number' ? d.preSeed : null,
      locked: Boolean(d.locked),
      seed: d.seed ?? index + 1,
    }))
    .sort((a, b) => a.seed - b.seed);
}

function reindexSeeds(entries: readonly SeedingEntry[]): SeedingEntry[] {
  return entries.map((e, index) => ({ ...e, seed: index + 1 }));
}

export function createSeedingHistory(initial: readonly SeedingEntry[]): SeedingHistory {
  return {
    current: reindexSeeds(initial),
    past: [],
  };
}

export function pushSeedingSnapshot(
  history: SeedingHistory,
  next: readonly SeedingEntry[],
): SeedingHistory {
  const prevClone = history.current.map((e) => ({ ...e }));
  const nextPast = [...history.past, prevClone].slice(-MAX_SEEDING_UNDO);
  return {
    current: reindexSeeds(next),
    past: nextPast,
  };
}

export function undoSeedingAction(history: SeedingHistory): SeedingHistory {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    current: previous.map((e) => ({ ...e })),
    past: history.past.slice(0, -1),
  };
}

/**
 * Conserve exactement l'index des éléments verrouillés et réinjecte les éléments non verrouillés triés/mélangés.
 */
function applyToUnlockedSlots(
  entries: readonly SeedingEntry[],
  transform: (unlocked: SeedingEntry[]) => SeedingEntry[],
): SeedingEntry[] {
  const unlocked = entries.filter((e) => !e.locked).map((e) => ({ ...e }));
  const transformed = transform(unlocked);
  let cursor = 0;
  return reindexSeeds(
    entries.map((entry) => (entry.locked ? { ...entry } : transformed[cursor++])),
  );
}

export function sortSeedingBySkill(
  entries: readonly SeedingEntry[],
  direction: 'asc' | 'desc' = 'desc',
): SeedingEntry[] {
  return applyToUnlockedSlots(entries, (unlocked) =>
    [...unlocked].sort((a, b) => {
      const diff = direction === 'desc' ? b.skillRating - a.skillRating : a.skillRating - b.skillRating;
      if (diff !== 0) return diff;
      return a.displayName.localeCompare(b.displayName);
    }),
  );
}

/**
 * Un participant avec pré-seed passe toujours avant un participant sans, même pour 0 ou un nombre négatif.
 */
export function sortSeedingByPreSeed(
  entries: readonly SeedingEntry[],
  direction: 'asc' | 'desc' = 'asc',
): SeedingEntry[] {
  return applyToUnlockedSlots(entries, (unlocked) =>
    [...unlocked].sort((a, b) => {
      if (a.hasPreSeed && !b.hasPreSeed) return -1;
      if (!a.hasPreSeed && b.hasPreSeed) return 1;
      if (a.hasPreSeed && b.hasPreSeed) {
        const diff =
          direction === 'asc'
            ? (a.preSeed as number) - (b.preSeed as number)
            : (b.preSeed as number) - (a.preSeed as number);
        if (diff !== 0) return diff;
      }
      return b.skillRating - a.skillRating;
    }),
  );
}

export function shuffleUnlockedSeeding(
  entries: readonly SeedingEntry[],
  rng: () => number = Math.random,
): SeedingEntry[] {
  return applyToUnlockedSlots(entries, (unlocked) => {
    const arr = [...unlocked];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  });
}

export function updateSeedingPreSeed(
  entries: readonly SeedingEntry[],
  participantId: string,
  preSeed: number | null,
): SeedingEntry[] {
  return entries.map((e) => {
    if (e.id !== participantId) return e;
    if (preSeed === null || !Number.isFinite(preSeed)) {
      return { ...e, hasPreSeed: false, preSeed: null };
    }
    return { ...e, hasPreSeed: true, preSeed: Math.round(preSeed) };
  });
}

export function toggleSeedingLock(
  entries: readonly SeedingEntry[],
  participantId: string,
): SeedingEntry[] {
  return entries.map((e) => (e.id === participantId ? { ...e, locked: !e.locked } : e));
}

export function setGlobalSeedingLock(
  entries: readonly SeedingEntry[],
  locked: boolean,
): SeedingEntry[] {
  return entries.map((e) => ({ ...e, locked }));
}
