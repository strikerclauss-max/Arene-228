import { useEffect, useState } from 'react';
import { Calendar, CalendarX2, Plus } from 'lucide-react';
import type { User } from 'firebase/auth';
import { getGameById } from '../data/gamesCatalog';
import { formatUtcInLocalZone } from '../domain/tournamentLifecycle';
import type { TournamentDoc } from '../domain/types';
import { listOwnedTournaments, listPublicTournaments } from '../firebase/arenaService';
import { commonText } from '../i18n/common';
import { tournamentsText } from '../i18n/tournaments';
import type { AppRoute } from '../components/AppShell';

interface TournamentsViewProps {
  user: User | null;
  onNavigate: (route: AppRoute) => void;
  onOpenTournament: (tournamentId: string) => void;
  onCreateTournament: () => void;
}

function TournamentRow({
  tournament,
  onOpen,
}: {
  tournament: TournamentDoc;
  onOpen: (id: string) => void;
}) {
  const game = getGameById(tournament.gameId);
  return (
    <button
      type="button"
      onClick={() => onOpen(tournament.id)}
      className="flex w-full flex-col gap-2 px-5 py-4 text-left transition-colors hover:bg-[#F6F8FC] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <div className="truncate font-semibold text-[#101B3D]">{tournament.name}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#4A5878]">
          <span>{game?.name ?? tournament.gameId}</span>
          <span className="tabular-nums">
            {tournament.teamSize}v{tournament.teamSize}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{formatUtcInLocalZone(tournament.startsAtUtc)}</span>
          </span>
          {tournament.prizeText && (
            <span className="font-medium text-[#101B3D]">{tournament.prizeText}</span>
          )}
        </div>
      </div>

      <span className="shrink-0 text-xs font-semibold text-[#2447E8]">
        {commonText.tournamentStatuses[tournament.status]}
      </span>
    </button>
  );
}

export function TournamentsView({
  user,
  onNavigate,
  onOpenTournament,
  onCreateTournament,
}: TournamentsViewProps) {
  const [publicList, setPublicList] = useState<TournamentDoc[]>([]);
  const [ownedList, setOwnedList] = useState<TournamentDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [pub, own] = await Promise.all([
          listPublicTournaments(),
          user ? listOwnedTournaments(user.uid) : Promise.resolve([]),
        ]);
        if (!active) return;
        setPublicList(pub);
        setOwnedList(own);
      } catch {
        if (active) {
          setError('Impossible de charger les tournois pour le moment. Réessayez plus tard.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const uniquePublic = publicList.filter(
    (t) => !ownedList.some((own) => own.id === t.id),
  );

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-[#D8E0EE] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold text-[#101B3D]">
            {tournamentsText.pageTitle}
          </h1>
          <p className="mt-2 max-w-2xl text-base text-[#4A5878]">
            {tournamentsText.pageSubtitle}
          </p>
        </div>

        {(user || ownedList.length > 0 || uniquePublic.length > 0) && (
          <button
            type="button"
            onClick={() => (user ? onCreateTournament() : onNavigate('account'))}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap bg-[#2447E8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1B38BF]"
          >
            {user && <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>
              {user ? tournamentsText.createButton : tournamentsText.empty.actionSignedOut}
            </span>
          </button>
        )}
      </header>

      {error && (
        <p role="alert" className="border border-[#D1293D]/40 bg-white p-4 text-sm text-[#D1293D]">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-[#4A5878]">Chargement…</p>
      ) : ownedList.length === 0 && uniquePublic.length === 0 ? (
        <section className="flex flex-col gap-4 border border-[#D8E0EE] bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CalendarX2 className="mt-0.5 h-5 w-5 shrink-0 text-[#4A5878]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-bold text-[#101B3D]">
                {tournamentsText.empty.title}
              </h2>
              <p className="mt-1 max-w-xl text-sm text-[#4A5878]">
                {tournamentsText.empty.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (user ? onCreateTournament() : onNavigate('account'))}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap bg-[#2447E8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1B38BF]"
          >
            {user ? tournamentsText.createButton : tournamentsText.empty.actionSignedOut}
          </button>
        </section>
      ) : (
        <div className="space-y-8">
          {ownedList.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-bold text-[#101B3D]">
                {tournamentsText.mineSectionTitle}
              </h2>
              <div className="divide-y divide-[#D8E0EE] border border-[#D8E0EE] bg-white">
                {ownedList.map((tournament) => (
                  <TournamentRow
                    key={tournament.id}
                    tournament={tournament}
                    onOpen={onOpenTournament}
                  />
                ))}
              </div>
            </section>
          )}

          {uniquePublic.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-bold text-[#101B3D]">
                {tournamentsText.publicSectionTitle}
              </h2>
              <div className="divide-y divide-[#D8E0EE] border border-[#D8E0EE] bg-white">
                {uniquePublic.map((tournament) => (
                  <TournamentRow
                    key={tournament.id}
                    tournament={tournament}
                    onOpen={onOpenTournament}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
