import { useEffect, useState } from 'react';
import { Calendar, CalendarX2, ChevronRight, Plus } from 'lucide-react';
import type { User } from 'firebase/auth';
import { getGameById } from '../data/gamesCatalog';
import { formatUtcInLocalZone } from '../domain/tournamentLifecycle';
import type { TournamentDoc } from '../domain/types';
import { listOwnedTournaments, listPublicTournaments } from '../firebase/arenaService';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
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
  formatLabel,
  statusLabel,
}: {
  tournament: TournamentDoc;
  onOpen: (id: string) => void;
  formatLabel: string;
  statusLabel: string;
}) {
  const game = getGameById(tournament.gameId);
  return (
    <button
      type="button"
      onClick={() => onOpen(tournament.id)}
      className="ui-motion flex min-h-[76px] w-full flex-col gap-2 px-5 py-4 text-left hover:bg-[var(--bg-surface-secondary)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <div className="truncate text-[17px] font-semibold text-[var(--text-primary)]">
          {tournament.name}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-[var(--text-secondary)]">
          <span className="font-medium text-[var(--text-primary)]">
            {game?.name ?? tournament.gameId}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {tournament.teamSize}v{tournament.teamSize}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{formatUtcInLocalZone(tournament.startsAtUtc)}</span>
          </span>
          {tournament.prizeText && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#F5B700]">{tournament.prizeText}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="text-[13px] font-semibold text-[var(--accent-text)]">{statusLabel}</span>
        <ChevronRight className="h-5 w-5 text-[var(--text-secondary)]" aria-hidden="true" />
      </div>
    </button>
  );
}

export function TournamentsView({
  user,
  onNavigate,
  onOpenTournament,
  onCreateTournament,
}: TournamentsViewProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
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
          setError(ui.tournaments.loadError);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user, ui.tournaments.loadError]);

  const uniquePublic = publicList.filter((t) => !ownedList.some((own) => own.id === t.id));

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-[var(--separator)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[32px] font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
            {ui.tournaments.title}
          </h1>
          <p className="mt-2 max-w-2xl text-[16px] text-[var(--text-secondary)]">
            {ui.tournaments.subtitle}
          </p>
        </div>

        {(user || ownedList.length > 0 || uniquePublic.length > 0) && (
          <button
            type="button"
            onClick={() => (user ? onCreateTournament() : onNavigate('account'))}
            className="ui-motion inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] bg-[var(--accent)] px-5 text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            {user && <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>{user ? ui.tournaments.createBtn : ui.tournaments.signInBtn}</span>
          </button>
        )}
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-[14px] border border-[var(--danger)]/40 bg-[var(--bg-surface)] p-4 text-[14px] text-[var(--danger)]"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 text-[15px] text-[var(--text-secondary)]">
          {ui.tournaments.loading}
        </div>
      ) : ownedList.length === 0 && uniquePublic.length === 0 ? (
        <section className="flex flex-col gap-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CalendarX2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
            <div>
              <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                {ui.tournaments.emptyTitle}
              </h2>
              <p className="mt-1 max-w-xl text-[15px] text-[var(--text-secondary)]">
                {ui.tournaments.emptyDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (user ? onCreateTournament() : onNavigate('account'))}
            className="ui-motion inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[14px] bg-[var(--accent)] px-5 text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            {user ? ui.tournaments.createBtn : ui.tournaments.signInBtn}
          </button>
        </section>
      ) : (
        <div className="space-y-8">
          {ownedList.length > 0 && (
            <section className="space-y-3">
              <h2 className="px-1 text-[20px] font-bold text-[var(--text-primary)]">
                {ui.tournaments.mineTitle}
              </h2>
              <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                {ownedList.map((tournament) => (
                  <TournamentRow
                    key={tournament.id}
                    tournament={tournament}
                    onOpen={onOpenTournament}
                    formatLabel={ui.tournaments.formats[tournament.format]}
                    statusLabel={ui.tournaments.statuses[tournament.status]}
                  />
                ))}
              </div>
            </section>
          )}

          {uniquePublic.length > 0 && (
            <section className="space-y-3">
              <h2 className="px-1 text-[20px] font-bold text-[var(--text-primary)]">
                {ui.tournaments.publicTitle}
              </h2>
              <div className="divide-y divide-[var(--separator)] overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
                {uniquePublic.map((tournament) => (
                  <TournamentRow
                    key={tournament.id}
                    tournament={tournament}
                    onOpen={onOpenTournament}
                    formatLabel={ui.tournaments.formats[tournament.format]}
                    statusLabel={ui.tournaments.statuses[tournament.status]}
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
