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

interface RankingsViewProps {
  user: User | null;
  ownedSpaces: SpaceDoc[];
  onRequireSignIn: () => void;
}

export function RankingsView({ user, ownedSpaces, onRequireSignIn }: RankingsViewProps) {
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

  // Formulaire création ladder
  const [showCreate, setShowCreate] = useState(false);
  const [newSpaceId, setNewSpaceId] = useState(ownedSpaces[0]?.id ?? '');
  const [newGameId, setNewGameId] = useState(GAMES_CATALOG[0].id);
  const [newName, setNewName] = useState('');
  const [newSeason, setNewSeason] = useState('Saison 1');

  // Formulaire résultat Elo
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
      setError('Impossible de charger les classements pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLadders();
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
      () => setError('Impossible de charger les joueurs de ce classement.'),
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
  }, [selectedLadderId]);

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
      setError('Créez d’abord un espace dans l’onglet Espaces.');
      return;
    }
    if (newName.trim().length < 3) {
      setError('Le nom du classement doit contenir au moins 3 caractères.');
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
      setNotice('Classement créé.');
    } catch {
      setError('Impossible de créer ce classement.');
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
          displayName: user.displayName || 'Joueur',
        });
        setNotice('Vous avez rejoint ce classement (Elo initial : 1000).');
      } catch {
        setError('Impossible de rejoindre ce classement pour le moment.');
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
        setError('Sélectionnez deux joueurs différents.');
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
        setNotice('Résultat enregistré et classement Elo mis à jour.');
      } catch {
        setError('Impossible d’enregistrer ce résultat.');
      } finally {
        setBusy(false);
      }
    };

    const handleResetSeason = async (event: FormEvent) => {
      event.preventDefault();
      if (nextSeasonName.trim().length < 2) {
        setError('Indiquez le nom de la nouvelle saison.');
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
        setNotice('Saison précédente archivée et points remis à zéro.');
      } catch {
        setError('Impossible de réinitialiser la saison.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedLadderId(null)}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#2447E8] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Retour aux classements</span>
        </button>

        <header className="flex flex-col gap-4 border border-[#D8E0EE] bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-4xl font-bold text-[#101B3D]">
              {selectedLadder.name}
            </h1>
            <p className="mt-1 text-sm text-[#4A5878]">
              {game?.name ?? selectedLadder.gameId} · {selectedLadder.season} · Départ{' '}
              <span className="tabular-nums">{selectedLadder.initialElo}</span> Elo (K ={' '}
              <span className="tabular-nums">{selectedLadder.kFactor}</span>)
            </p>
          </div>
          {!myEntry ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleJoin()}
              className="min-h-[44px] shrink-0 bg-[#2447E8] px-5 text-sm font-semibold text-white hover:bg-[#1B38BF] disabled:opacity-60"
            >
              {rankingsText.joinBtn}
            </button>
          ) : (
            <span className="text-sm font-semibold text-[#0E7C52]">
              {rankingsText.joinedLabel} ({myEntry.elo} Elo)
            </span>
          )}
        </header>

        {error && <p className="border border-[#D1293D]/40 bg-white p-3 text-sm text-[#D1293D]">{error}</p>}
        {notice && <p className="border border-[#0E7C52]/40 bg-white p-3 text-sm text-[#0E7C52]">{notice}</p>}

        {closeOpponents.length > 0 && (
          <section className="border border-[#D8E0EE] bg-white p-5">
            <h2 className="font-display text-xl font-bold text-[#101B3D]">
              {rankingsText.closeOpponentsTitle}
            </h2>
            <div className="mt-3 flex flex-wrap gap-3">
              {closeOpponents.map((opp) => (
                <div
                  key={opp.id}
                  className="border border-[#D8E0EE] bg-[#F6F8FC] px-4 py-2 text-sm"
                >
                  <strong className="text-[#101B3D]">{opp.displayName}</strong>{' '}
                  <span className="text-[#4A5878] tabular-nums">({opp.elo} Elo)</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="border border-[#D8E0EE] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8E0EE] bg-[#F6F8FC] text-xs font-semibold uppercase tracking-wide text-[#4A5878]">
                  <th className="px-4 py-2.5">{rankingsText.columns.rank}</th>
                  <th className="px-4 py-2.5">{rankingsText.columns.player}</th>
                  <th className="px-4 py-2.5 text-right">{rankingsText.columns.elo}</th>
                  <th className="px-4 py-2.5 text-right">{rankingsText.columns.record}</th>
                  <th className="px-4 py-2.5 text-right">{rankingsText.columns.streak}</th>
                  <th className="px-4 py-2.5 text-right">{rankingsText.columns.peak}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F9]">
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[#4A5878]">
                      Aucun joueur inscrit dans cette saison pour le moment.
                    </td>
                  </tr>
                ) : (
                  entries.map((e, idx) => (
                    <tr key={e.id}>
                      <td className="px-4 py-2.5 font-display text-lg font-bold text-[#101B3D] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-[#101B3D]">{e.displayName}</td>
                      <td className="px-4 py-2.5 text-right font-display text-lg font-bold text-[#2447E8] tabular-nums">
                        {e.elo}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#4A5878] tabular-nums">
                        {e.wins} / {e.losses}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#4A5878] tabular-nums">
                        {e.streak > 0 ? `+${e.streak}` : e.streak}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#4A5878] tabular-nums">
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
              className="space-y-3 border border-[#D8E0EE] bg-white p-5"
            >
              <h2 className="font-display text-xl font-bold text-[#101B3D]">
                {rankingsText.recordMatchTitle}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  aria-label="Joueur A"
                  value={playerAId || entries[0]?.id || ''}
                  onChange={(e) => setPlayerAId(e.target.value)}
                  className="min-h-[44px] border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
                >
                  {entries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.displayName} ({e.elo})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Joueur B"
                  value={playerBId || entries[1]?.id || ''}
                  onChange={(e) => setPlayerBId(e.target.value)}
                  className="min-h-[44px] border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
                >
                  {entries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.displayName} ({e.elo})
                    </option>
                  ))}
                </select>
              </div>
              <select
                aria-label="Résultat"
                value={winner}
                onChange={(e) => setWinner(e.target.value as 'A' | 'B' | 'draw')}
                className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
              >
                <option value="A">Victoire du joueur 1</option>
                <option value="B">Victoire du joueur 2</option>
                <option value="draw">Match nul</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] w-full bg-[#2447E8] px-4 text-sm font-semibold text-white hover:bg-[#1B38BF] disabled:opacity-60"
              >
                {rankingsText.recordBtn}
              </button>
            </form>

            <form
              onSubmit={handleResetSeason}
              className="space-y-3 border border-[#D8E0EE] bg-white p-5"
            >
              <h2 className="font-display text-xl font-bold text-[#101B3D]">
                {rankingsText.resetSeasonTitle}
              </h2>
              <input
                type="text"
                value={nextSeasonName}
                onChange={(e) => setNextSeasonName(e.target.value)}
                placeholder={rankingsText.resetSeasonPlaceholder}
                className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-[#101B3D] bg-white px-4 text-sm font-semibold text-[#101B3D] hover:bg-[#F6F8FC] disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{rankingsText.resetSeasonBtn}</span>
              </button>
            </form>
          </section>
        )}

        {matches.length > 0 && (
          <section className="border border-[#D8E0EE] bg-white p-5">
            <h2 className="font-display mb-3 text-xl font-bold text-[#101B3D]">
              {rankingsText.historyTitle}
            </h2>
            <ul className="divide-y divide-[#EEF2F9] text-sm">
              {matches.slice(0, 10).map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <strong className={m.winner === 'A' ? 'text-[#0E7C52]' : 'text-[#101B3D]'}>
                      {m.playerAName}
                    </strong>{' '}
                    vs{' '}
                    <strong className={m.winner === 'B' ? 'text-[#0E7C52]' : 'text-[#101B3D]'}>
                      {m.playerBName}
                    </strong>
                  </span>
                  <span className="text-xs text-[#4A5878] tabular-nums">
                    {m.deltaA >= 0 ? `+${m.deltaA}` : m.deltaA} /{' '}
                    {m.deltaB >= 0 ? `+${m.deltaB}` : m.deltaB} Elo
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {selectedLadder.historySeasons && selectedLadder.historySeasons.length > 0 && (
          <section className="border border-[#D8E0EE] bg-white p-5 text-sm">
            <h2 className="font-display mb-2 text-xl font-bold text-[#101B3D]">
              {rankingsText.archivedSeasonsLabel}
            </h2>
            <ul className="list-disc pl-5 text-[#4A5878]">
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
      <header className="flex flex-col gap-4 border-b border-[#D8E0EE] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold text-[#101B3D]">
            {rankingsText.pageTitle}
          </h1>
          <p className="mt-2 max-w-2xl text-base text-[#4A5878]">{rankingsText.subtitle}</p>
        </div>
        {user && ownedSpaces.length > 0 && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 bg-[#2447E8] px-5 text-sm font-semibold text-white hover:bg-[#1B38BF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{rankingsText.createBtn}</span>
          </button>
        )}
      </header>

      {showCreate && ownedSpaces.length > 0 && (
        <form
          onSubmit={handleCreateLadder}
          className="space-y-4 border border-[#D8E0EE] bg-white p-6"
        >
          <h2 className="font-display text-2xl font-bold text-[#101B3D]">
            {rankingsText.createTitle}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label="Espace"
              value={newSpaceId || ownedSpaces[0]?.id || ''}
              onChange={(e) => setNewSpaceId(e.target.value)}
              className="min-h-[44px] border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
            >
              {ownedSpaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Jeu"
              value={newGameId}
              onChange={(e) => setNewGameId(e.target.value)}
              className="min-h-[44px] border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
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
              placeholder="Nom du ladder"
              className="min-h-[44px] border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
            />
            <input
              type="text"
              value={newSeason}
              onChange={(e) => setNewSeason(e.target.value)}
              placeholder="Saison 1"
              className="min-h-[44px] border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
            />
          </div>
          {error && <p className="text-sm text-[#D1293D]">{error}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[44px] border border-[#D8E0EE] px-4 text-sm font-semibold"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] bg-[#2447E8] px-5 text-sm font-semibold text-white hover:bg-[#1B38BF] disabled:opacity-60"
            >
              Créer
            </button>
          </div>
        </form>
      )}

      {/* Filtres */}
      <div className="flex flex-wrap gap-3">
        <select
          aria-label="Filtrer par jeu"
          value={gameFilter}
          onChange={(e) => setGameFilter(e.target.value)}
          className="min-h-[42px] border border-[#D8E0EE] bg-white px-3 text-sm"
        >
          <option value="all">{rankingsText.allGames}</option>
          {GAMES_CATALOG.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        {seasons.length > 0 && (
          <select
            aria-label="Filtrer par saison"
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value)}
            className="min-h-[42px] border border-[#D8E0EE] bg-white px-3 text-sm"
          >
            <option value="all">{rankingsText.allSeasons}</option>
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-[#4A5878]">Chargement…</p>
      ) : filteredLadders.length === 0 ? (
        <section className="flex flex-col gap-4 border border-[#D8E0EE] bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-[#4A5878]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-bold text-[#101B3D]">
                {rankingsText.emptyTitle}
              </h2>
              <p className="mt-1 text-sm text-[#4A5878]">{rankingsText.emptyDesc}</p>
            </div>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="min-h-[44px] shrink-0 bg-[#2447E8] px-5 text-sm font-semibold text-white hover:bg-[#1B38BF]"
            >
              Se connecter avec Google
            </button>
          )}
        </section>
      ) : (
        <div className="divide-y divide-[#D8E0EE] border border-[#D8E0EE] bg-white">
          {filteredLadders.map((l) => {
            const game = getGameById(l.gameId);
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setSelectedLadderId(l.id)}
                className="flex w-full flex-col gap-1 px-5 py-4 text-left hover:bg-[#F6F8FC] sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="font-semibold text-[#101B3D]">{l.name}</div>
                  <div className="text-xs text-[#4A5878]">
                    {game?.name ?? l.gameId} · {l.season}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#2447E8]">Ouvrir le classement</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
