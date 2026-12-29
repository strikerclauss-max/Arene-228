import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Lock,
  Save,
  Shuffle,
  Undo2,
  Unlock,
} from 'lucide-react';
import type { ParticipantDoc } from '../domain/types';
import {
  MAX_SEEDING_UNDO,
  createSeedingHistory,
  participantDocsToSeedingEntries,
  pushSeedingSnapshot,
  setGlobalSeedingLock,
  shuffleUnlockedSeeding,
  sortSeedingByPreSeed,
  sortSeedingBySkill,
  toggleSeedingLock,
  undoSeedingAction,
  updateSeedingPreSeed,
  type SeedingHistory,
} from '../domain/seeding';
import { saveSeedingBatch } from '../firebase/formatsService';
import { formatsText } from '../i18n/formats';

interface SeedingManagerProps {
  tournamentId: string;
  participants: ParticipantDoc[];
  onSaved?: () => void;
  onError?: (message: string) => void;
}

export function SeedingManager({
  tournamentId,
  participants,
  onSaved,
  onError,
}: SeedingManagerProps) {
  const [history, setHistory] = useState<SeedingHistory>(() =>
    createSeedingHistory(participantDocsToSeedingEntries(participants)),
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [preSeedDrafts, setPreSeedDrafts] = useState<Record<string, string>>({});

  // Resynchroniser la liste si des participants sont ajoutés/supprimés tant qu'il n'y a pas de modification locale en attente
  useEffect(() => {
    if (!dirty) {
      setHistory(createSeedingHistory(participantDocsToSeedingEntries(participants)));
      setPreSeedDrafts({});
    }
  }, [participants, dirty]);

  const entries = history.current;
  const allLocked = entries.length > 0 && entries.every((e) => e.locked);
  const undoCount = history.past.length;

  const commitLocal = (next: SeedingHistory['current']) => {
    setSavedNotice(false);
    setDirty(true);
    setHistory((prev) => pushSeedingSnapshot(prev, next));
  };

  const handleSortSkillDesc = () => commitLocal(sortSeedingBySkill(entries, 'desc'));
  const handleSortSkillAsc = () => commitLocal(sortSeedingBySkill(entries, 'asc'));
  const handleSortPreSeedAsc = () => commitLocal(sortSeedingByPreSeed(entries, 'asc'));
  const handleSortPreSeedDesc = () => commitLocal(sortSeedingByPreSeed(entries, 'desc'));
  const handleShuffle = () => commitLocal(shuffleUnlockedSeeding(entries));
  const handleToggleGlobalLock = () => commitLocal(setGlobalSeedingLock(entries, !allLocked));
  const handleToggleRowLock = (id: string) => commitLocal(toggleSeedingLock(entries, id));

  const handlePreSeedChange = (id: string, raw: string) => {
    setPreSeedDrafts((prev) => ({ ...prev, [id]: raw }));
    const trimmed = raw.trim();
    if (trimmed === '') {
      commitLocal(updateSeedingPreSeed(entries, id, null));
      return;
    }
    if (trimmed === '-') {
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed)) return;
    commitLocal(updateSeedingPreSeed(entries, id, parsed));
  };

  const handlePreSeedBlur = (id: string) => {
    setPreSeedDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleUndo = () => {
    if (history.past.length === 0) return;
    setSavedNotice(false);
    setDirty(true);
    setPreSeedDrafts({});
    setHistory((prev) => undoSeedingAction(prev));
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      await saveSeedingBatch(tournamentId, entries);
      setDirty(false);
      setSavedNotice(true);
      onSaved?.();
    } catch {
      onError?.('Impossible d’enregistrer le seeding pour le moment.');
    } finally {
      setSaving(false);
    }
  };

  if (entries.length < 2) return null;

  return (
    <section
      aria-labelledby="seeding-manager-title"
      className="rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)]"
    >
      <div className="border-b border-[var(--separator)] p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2
              id="seeding-manager-title"
              className="font-display text-2xl font-bold text-[var(--text-primary)]"
            >
              {formatsText.seeding.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{formatsText.seeding.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={undoCount === 0 || saving}
              onClick={handleUndo}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)] disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
            >
              <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {formatsText.seeding.undo} ({undoCount}/{MAX_SEEDING_UNDO})
              </span>
            </button>
            <button
              type="button"
              disabled={!dirty || saving}
              onClick={() => void handleSave()}
              className="inline-flex min-h-[40px] items-center gap-1.5 bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{saving ? formatsText.seeding.saving : formatsText.seeding.save}</span>
            </button>
          </div>
        </div>

        {/* Barre d'actions de tri et verrouillage */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSortSkillDesc}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{formatsText.seeding.sortSkillDesc}</span>
          </button>
          <button
            type="button"
            onClick={handleSortSkillAsc}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{formatsText.seeding.sortSkillAsc}</span>
          </button>
          <button
            type="button"
            onClick={handleSortPreSeedAsc}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
          >
            <span>{formatsText.seeding.sortPreSeedAsc}</span>
          </button>
          <button
            type="button"
            onClick={handleSortPreSeedDesc}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
          >
            <span>{formatsText.seeding.sortPreSeedDesc}</span>
          </button>
          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{formatsText.seeding.shuffle}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleGlobalLock}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--separator)]"
          >
            {allLocked ? (
              <>
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatsText.seeding.unlockAll}</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatsText.seeding.lockAll}</span>
              </>
            )}
          </button>
        </div>

        {savedNotice && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#6EE7B7]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formatsText.seeding.saved}</span>
          </div>
        )}
      </div>

      {/* Tableau des rangs de seeding */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              <th className="px-4 py-2.5">Seed</th>
              <th className="px-4 py-2.5">Participant</th>
              <th className="px-4 py-2.5 text-right">Niveau</th>
              <th className="px-4 py-2.5">Pré-seed</th>
              <th className="px-4 py-2.5 text-right">Position</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--separator)]">
            {entries.map((entry) => (
              <tr
                key={entry.id}
                className={entry.locked ? 'bg-[#F5B700]/8' : 'bg-[var(--bg-surface)]'}
              >
                <td className="px-4 py-2.5 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  #{entry.seed}
                </td>
                <td className="px-4 py-2.5 font-semibold text-[var(--text-primary)]">
                  {entry.displayName}
                </td>
                <td className="px-4 py-2.5 text-right text-[var(--text-secondary)] tabular-nums">
                  {entry.skillRating}
                </td>
                <td className="px-4 py-2.5">
                  <input
                    type="number"
                    step={1}
                    aria-label={`Pré-seed de ${entry.displayName}`}
                    value={
                      entry.id in preSeedDrafts
                        ? preSeedDrafts[entry.id]
                        : entry.hasPreSeed && entry.preSeed !== null
                          ? String(entry.preSeed)
                          : ''
                    }
                    onChange={(e) => handlePreSeedChange(entry.id, e.target.value)}
                    onBlur={() => handlePreSeedBlur(entry.id)}
                    placeholder={formatsText.seeding.preSeedPlaceholder}
                    className="min-h-[38px] w-36 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-2.5 text-xs tabular-nums focus:border-[var(--accent-text)] focus:outline-none"
                  />
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleToggleRowLock(entry.id)}
                    aria-pressed={entry.locked}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 border px-2.5 text-xs font-semibold ${
                      entry.locked
                        ? 'border-[var(--separator)] bg-[#0B1E5B] text-white'
                        : 'border-[var(--separator)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--separator)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {entry.locked ? (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{formatsText.seeding.lockedLabel}</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{formatsText.seeding.unlockedLabel}</span>
                      </>
                    )}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
