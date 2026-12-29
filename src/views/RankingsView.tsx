import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Plus, RotateCcw, Trophy } from 'lucide-react';
import type { User } from 'firebase/auth';
import { GAMES_CATALOG, getGameById } from '../data/gamesCatalog';
import { suggestCloseOpponents, type LadderEntry } from '../domain/ladders';
import type { LadderDoc, LadderMatchDoc, SpaceDoc } from '../domain/types';
import {
  createLadder,
  joinLadder,
  listActiveLadders,
  recordLadderMatchResult,
  resetLadderSeason,
  subscribeLadderEntries,
  subscribeLadderMatches,
} from '../firebase/step5Service';
import { rankingsText } from '../i18n/step5';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';

interface RankingsViewProps {
  user: User | null;
  ownedSpaces: SpaceDoc[];
  onRequireSignIn: () => void;
}

export function RankingsView({ user, ownedSpaces, onRequireSignIn }: RankingsViewProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);

  const [ladders, setLadders] = useState<LadderDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [gameFilter, setGameFilter] = useState('all');
  const [seasonFilter, setSeasonFilter] = useState('all');
  const [selectedLadderId, setSelectedLadderId] = useState<string | null>(null);

  const [entries, setEntries] = useState<LadderEntry[]>([]);
  const [matches, setMatches] = useState<LadderMatchDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create ladder form
  const [showCreate, setShowCreate] = useState(false);
  const [newSpaceId, setNewSpaceId] = useState(ownedSpaces[0]?.id ?? '');
  const [newGameId, setNewGameId] = useState(GAMES_CATALOG[0].id);
  const [newName, setNewName] = useState('');
  const [newSeason, setNewSeason] = useState('Saison 1');

  // Elo match result form
  const [playerAId, setPlayerAId] = useState('');
  const [playerBId, setPlayerBId] = useState('');
  const [winner, setWinner] = useState<'A' | 'B' | 'draw'>('A');
  const [nextSeasonName, setNextSeasonName] = useState('');

  const loadLadders = async () => {
    setLoading(true);
    try {
      const list = await listActiveLadders();
      setLadders(list);
    } catch {
      setError(
        locale === 'en'
          ? 'Unable to load rankings right now.'
          : 'Impossible de charger les classements pour le moment.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLadders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!newSpaceId && ownedSpaces[0]?.id) {
      setNewSpaceId(ownedSpaces[0].id);
    }
  }, [ownedSpaces, newSpaceId]);

  const selectedLadder = useMemo(
    () => ladders.find((l) => l.id === selectedLadderId) ?? null,
    [ladders, selectedLadderId],
  );

  useEffect(() => {
    if (!selectedLadderId) {
      setEntries([]);
      setMatches([]);
      return;
    }
    const unsubEntries = subscribeLadderEntries(
      selectedLadderId,
      (rows) => setEntries(rows),
      () =>
        setError(
          locale === 'en'
            ? 'Unable to load players for this ladder.'
            : 'Impossible de charger les joueurs de ce classement.',
        ),
    );
    const unsubMatches = subscribeLadderMatches(
      selectedLadderId,
      (rows) => setMatches(rows),
      () => {},
    );
    return () => {
      unsubEntries();
      unsubMatches();
    };
  }, [selectedLadderId, locale]);

  const seasons = useMemo(
    () => Array.from(new Set(ladders.map((l) => l.season))),
    [ladders],
  );

  const filteredLadders = useMemo(
    () =>
      ladders.filter(
        (l) =>
          (gameFilter === 'all' || l.gameId === gameFilter) &&
          (seasonFilter === 'all' || l.season === seasonFilter),
      ),
    [ladders, gameFilter, seasonFilter],
  );

  const handleCreateLadder = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const spaceId = newSpaceId || ownedSpaces[0]?.id;
    if (!spaceId) {
      setError(
        locale === 'en'
          ? 'Create a space first in My spaces.'
          : 'Créez d’abord un espace dans l’onglet Espaces.',
      );
      return;
    }
    if (newName.trim().length < 3) {
      setError(
        locale === 'en'
          ? 'Ladder name must be at least 3 characters.'
          : 'Le nom du classement doit contenir au moins 3 caractères.',
      );
      return;
    }
    setBusy(true);
    try {
      const id = await createLadder({
        spaceId,
        gameId: newGameId,
        name: newName,
        season: newSeason,
      });
      setNewName('');
      setShowCreate(false);
      await loadLadders();
      setSelectedLadderId(id);
      setNotice(locale === 'en' ? 'Ladder created.' : 'Classement créé.');
    } catch {
      setError(locale === 'en' ? 'Unable to create ladder.' : 'Impossible de créer ce classement.');
    } finally {
      setBusy(false);
    }
  };

  if (selectedLadder) {
    const isOwner = ownedSpaces.some((s) => s.id === selectedLadder.spaceId);
    const myEntry = user ? entries.find((e) => e.userId === user.uid) ?? null : null;
    const closeOpponents =
      user && myEntry ? suggestCloseOpponents(entries, myEntry.id, 3) : [];
    const game = getGameById(selectedLadder.gameId);

    const handleJoin = async () => {
      if (!user) {
        onRequireSignIn();
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await joinLadder({
          ladder: selectedLadder,
          userId: user.uid,
          displayName: user.displayName || (locale === 'en' ? 'Player' : 'Joueur'),
        });
        setNotice(
          locale === 'en'
            ? 'You joined this ladder (initial rating: 1000 Elo).'
            : 'Vous avez rejoint ce classement (Elo initial : 1000).',
        );
      } catch {
        setError(
          locale === 'en'
            ? 'Unable to join this ladder right now.'
            : 'Impossible de rejoindre ce classement pour le moment.',
        );
      } finally {
        setBusy(false);
      }
    };

    const handleRecordMatch = async (event: FormEvent) => {
      event.preventDefault();
      setError(null);
      const idA = playerAId || entries[0]?.id;
      const idB = playerBId || entries[1]?.id;
      if (!idA || !idB || idA === idB) {
        setError(
          locale === 'en'
            ? 'Select two different players.'
            : 'Sélectionnez deux joueurs différents.',
        );
        return;
      }
      const entryA = entries.find((e) => e.id === idA);
      const entryB = entries.find((e) => e.id === idB);
      if (!entryA || !entryB) return;

      setBusy(true);
      try {
        await recordLadderMatchResult({
          ladder: selectedLadder,
          entryA,
          entryB,
          winner,
        });
        setNotice(
          locale === 'en'
            ? 'Match recorded and Elo standings updated.'
            : 'Résultat enregistré et classement Elo mis à jour.',
        );
      } catch {
        setError(
          locale === 'en'
            ? 'Unable to record match result.'
            : 'Impossible d’enregistrer ce résultat.',
        );
      } finally {
        setBusy(false);
      }
    };

    const handleResetSeason = async (event: FormEvent) => {
      event.preventDefault();
      if (nextSeasonName.trim().length < 2) {
        setError(
          locale === 'en'
            ? 'Enter the name of the new season.'
            : 'Indiquez le nom de la nouvelle saison.',
        );
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await resetLadderSeason({
          ladder: selectedLadder,
          entries,
          nextSeason: nextSeasonName,
        });
        setNextSeasonName('');
        await loadLadders();
        setNotice(
          locale === 'en'
            ? 'Previous season archived and ratings reset.'
            : 'Saison précédente archivée et points remis à zéro.',
        );
      } catch {
        setError(
          locale === 'en'
            ? 'Unable to reset season.'
            : 'Impossible de réinitialiser la saison.',
        );
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedLadderId(null)}
          className="ui-motion inline-flex min-h-[44px] items-center gap-2 text-[14px] font-semibold text-[var(--accent-text)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{locale === 'en' ? 'Back to rankings' : 'Retour aux classements'}</span>
        </button>

        <header className="flex flex-col gap-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
              {selectedLadder.name}
            </h1>
            <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
              {game?.name ?? selectedLadder.gameId} · {selectedLadder.season} ·{' '}
              <span className="tabular-nums">{selectedLadder.initialElo}</span> Elo (K ={' '}
              <span className="tabular-nums">{selectedLadder.kFactor}</span>)
            </p>
          </div>
          {!myEntry ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleJoin()}
              className="ui-motion min-h-[44px] shrink-0 rounded-[12px] bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {rankingsText.joinBtn}
            </button>
          ) : (
            <span className="text-[14px] font-semibold text-[#6EE7B7]">
              {rankingsText.joinedLabel} ({myEntry.elo} Elo)
            </span>
          )}
        </header>

        {error && (
          <p className="rounded-[14px] border border-[#FB7185]/40 bg-[#FB7185]/10 p-3 text-[14px] text-[#FDA4AF]">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-[14px] border border-[#34D399]/40 bg-[#34D399]/10 p-3 text-[14px] text-[#6EE7B7]">
            {notice}
          </p>
        )}

        {closeOpponents.length > 0 && (
          <section className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
              {rankingsText.closeOpponentsTitle}
            </h2>
            <div className="mt-3 flex flex-wrap gap-3">
              {closeOpponents.map((opp) => (
                <div
                  key={opp.id}
                  className="rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 py-2 text-[14px]"
                >
                  <strong className="text-[var(--text-primary)]">{opp.displayName}</strong>{' '}
                  <span className="text-[var(--text-secondary)] tabular-nums">({opp.elo} Elo)</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-[var(--separator)] bg-[var(--bg-surface-secondary)] text-[12px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  <th className="px-4 py-3">{rankingsText.columns.rank}</th>
                  <th className="px-4 py-3">{rankingsText.columns.player}</th>
                  <th className="px-4 py-3 text-right">{rankingsText.columns.elo}</th>
                  <th className="px-4 py-3 text-right">{rankingsText.columns.record}</th>
                  <th className="px-4 py-3 text-right">{rankingsText.columns.streak}</th>
                  <th className="px-4 py-3 text-right">{rankingsText.columns.peak}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--separator)]">
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[var(--text-secondary)]">
                      {locale === 'en'
                        ? 'No players registered in this season yet.'
                        : 'Aucun joueur inscrit dans cette saison pour le moment.'}
                    </td>
                  </tr>
                ) : (
                  entries.map((e, idx) => (
                    <tr key={e.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 text-[16px] font-bold text-[var(--text-primary)] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                        {e.displayName}
                      </td>
                      <td className="px-4 py-3 text-right text-[18px] font-bold text-[var(--accent-text)] tabular-nums">
                        {e.elo}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {e.wins} / {e.losses}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {e.streak > 0 ? `+${e.streak}` : e.streak}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)] tabular-nums">
                        {e.peakElo}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {isOwner && entries.length >= 2 && (
          <section className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleRecordMatch}
              className="space-y-3 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5"
            >
              <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                {rankingsText.recordMatchTitle}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  aria-label="Player A"
                  value={playerAId || entries[0]?.id || ''}
                  onChange={(e) => setPlayerAId(e.target.value)}
                  className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)]"
                >
                  {entries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.displayName} ({e.elo})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Player B"
                  value={playerBId || entries[1]?.id || ''}
                  onChange={(e) => setPlayerBId(e.target.value)}
                  className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)]"
                >
                  {entries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.displayName} ({e.elo})
                    </option>
                  ))}
                </select>
              </div>
              <select
                aria-label="Result"
                value={winner}
                onChange={(e) => setWinner(e.target.value as 'A' | 'B' | 'draw')}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)]"
              >
                <option value="A">{locale === 'en' ? 'Player 1 wins' : 'Victoire du joueur 1'}</option>
                <option value="B">{locale === 'en' ? 'Player 2 wins' : 'Victoire du joueur 2'}</option>
                <option value="draw">{locale === 'en' ? 'Draw' : 'Match nul'}</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="ui-motion min-h-[44px] w-full rounded-[12px] bg-[var(--accent)] px-4 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {rankingsText.recordBtn}
              </button>
            </form>

            <form
              onSubmit={handleResetSeason}
              className="space-y-3 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5"
            >
              <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                {rankingsText.resetSeasonTitle}
              </h2>
              <input
                type="text"
                value={nextSeasonName}
                onChange={(e) => setNextSeasonName(e.target.value)}
                placeholder={rankingsText.resetSeasonPlaceholder}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
              />
              <button
                type="submit"
                disabled={busy}
                className="ui-motion inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[14px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{rankingsText.resetSeasonBtn}</span>
              </button>
            </form>
          </section>
        )}

        {matches.length > 0 && (
          <section className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5">
            <h2 className="mb-3 text-[18px] font-bold text-[var(--text-primary)]">
              {rankingsText.historyTitle}
            </h2>
            <ul className="divide-y divide-[var(--separator)] text-[14px]">
              {matches.slice(0, 10).map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-[var(--text-secondary)]">
                    <strong className={m.winner === 'A' ? 'text-[#6EE7B7]' : 'text-[var(--text-primary)]'}>
                      {m.playerAName}
                    </strong>{' '}
                    vs{' '}
                    <strong className={m.winner === 'B' ? 'text-[#6EE7B7]' : 'text-[var(--text-primary)]'}>
                      {m.playerBName}
                    </strong>
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                    {m.deltaA >= 0 ? `+${m.deltaA}` : m.deltaA} /{' '}
                    {m.deltaB >= 0 ? `+${m.deltaB}` : m.deltaB} Elo
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {selectedLadder.historySeasons && selectedLadder.historySeasons.length > 0 && (
          <section className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5 text-[14px]">
            <h2 className="mb-2 text-[18px] font-bold text-[var(--text-primary)]">
              {rankingsText.archivedSeasonsLabel}
            </h2>
            <ul className="list-disc pl-5 text-[var(--text-secondary)]">
              {selectedLadder.historySeasons.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-[var(--separator)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[32px] font-bold tracking-tight text-[var(--text-primary)]">
            {ui.rankings.title}
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] text-[var(--text-secondary)]">
            {ui.rankings.subtitle}
          </p>
        </div>
        {user && ownedSpaces.length > 0 && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="ui-motion inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[12px] bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[#1D4ED8]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{ui.rankings.createBtn}</span>
          </button>
        )}
      </header>

      {showCreate && ownedSpaces.length > 0 && (
        <form
          onSubmit={handleCreateLadder}
          className="space-y-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6"
        >
          <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
            {rankingsText.createTitle}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label="Space"
              value={newSpaceId || ownedSpaces[0]?.id || ''}
              onChange={(e) => setNewSpaceId(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)]"
            >
              {ownedSpaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Game"
              value={newGameId}
              onChange={(e) => setNewGameId(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)]"
            >
              {GAMES_CATALOG.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={locale === 'en' ? 'Ladder name' : 'Nom du ladder'}
              className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
            />
            <input
              type="text"
              value={newSeason}
              onChange={(e) => setNewSeason(e.target.value)}
              placeholder="Season 1"
              className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
            />
          </div>
          {error && <p className="text-[13px] text-[#FDA4AF]">{error}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="ui-motion min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface-secondary)] px-4 text-[14px] font-semibold text-[var(--text-primary)]"
            >
              {locale === 'en' ? 'Cancel' : 'Annuler'}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="ui-motion min-h-[44px] rounded-[12px] bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {locale === 'en' ? 'Create' : 'Créer'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          aria-label="Filter by game"
          value={gameFilter}
          onChange={(e) => setGameFilter(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)]"
        >
          <option value="all">{ui.rankings.allGames}</option>
          {GAMES_CATALOG.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        {seasons.length > 0 && (
          <select
            aria-label="Filter by season"
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value)}
            className="min-h-[44px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)]"
          >
            <option value="all">{ui.rankings.allSeasons}</option>
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <p className="text-[14px] text-[var(--text-secondary)]">
          {ui.tournaments.loading}
        </p>
      ) : filteredLadders.length === 0 ? (
        <section className="flex flex-col gap-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-[var(--gold)]" aria-hidden="true" />
            <div>
              <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                {ui.rankings.emptyTitle}
              </h2>
              <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                {ui.rankings.emptyDesc}
              </p>
            </div>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="ui-motion min-h-[44px] shrink-0 rounded-[12px] bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[#1D4ED8]"
            >
              {ui.rankings.signInBtn}
            </button>
          )}
        </section>
      ) : (
        <div className="overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] divide-y divide-[var(--separator)]">
          {filteredLadders.map((l) => {
            const game = getGameById(l.gameId);
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setSelectedLadderId(l.id)}
                className="ui-motion flex w-full flex-col gap-1 px-5 py-4 text-left hover:bg-[var(--bg-surface-secondary)] sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="text-[15px] font-semibold text-[var(--text-primary)]">
                    {l.name}
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    {game?.name ?? l.gameId} · {l.season}
                  </div>
                </div>
                <span className="text-[13px] font-semibold text-[var(--accent-text)]">
                  {ui.rankings.openBtn}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
