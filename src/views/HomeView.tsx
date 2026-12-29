import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getGameById } from '../data/gamesCatalog';
import { formatUtcInLocalZone } from '../domain/tournamentLifecycle';
import type { TournamentDoc } from '../domain/types';
import { listPublicTournaments } from '../firebase/arenaService';
import { commonText } from '../i18n/common';
import type { AppRoute } from '../components/AppShell';

interface HomeViewProps {
  isSignedIn: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenTournament: (tournamentId: string) => void;
  onCreateTournament: () => void;
}

export function HomeView({
  isSignedIn,
  onNavigate,
  onOpenTournament,
  onCreateTournament,
}: HomeViewProps) {
  const [publicTournaments, setPublicTournaments] = useState<TournamentDoc[]>([]);
  const [loadingTournaments, setLoadingTournaments] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const list = await listPublicTournaments();
        if (active) setPublicTournaments(list.slice(0, 6));
      } catch {
        if (active) setPublicTournaments([]);
      } finally {
        if (active) setLoadingTournaments(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Bandeau bleu nuit avec fines lignes de terrain (accueil uniquement) */}
      <section className="relative overflow-hidden rounded-[22px] bg-[#0B1E5B] px-6 py-8 text-white sm:px-8 sm:py-10">
        <svg
          aria-hidden="true"
          viewBox="0 0 800 280"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <g fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5">
            <rect x="24" y="20" width="752" height="240" rx="4" />
            <line x1="400" y1="20" x2="400" y2="260" />
            <circle cx="400" cy="140" r="56" />
            <circle cx="400" cy="140" r="3" fill="rgba(255,255,255,0.28)" stroke="none" />
            <rect x="24" y="72" width="96" height="136" />
            <rect x="24" y="106" width="38" height="68" />
            <rect x="680" y="72" width="96" height="136" />
            <rect x="738" y="106" width="38" height="68" />
            <path d="M120 112 A42 42 0 0 1 120 168" />
            <path d="M680 112 A42 42 0 0 0 680 168" />
          </g>
        </svg>

        <div className="relative max-w-2xl">
          <p className="text-[13px] font-semibold tracking-wide text-[#DCE6FF]">
            {commonText.brand}
          </p>
          <h1 className="mt-2 text-[34px] font-bold leading-[1.12] tracking-[-0.02em] text-white sm:text-[40px]">
            Vos tournois, clairs et organisés
          </h1>
          <p className="mt-3 text-[17px] leading-[1.45] text-[#DCE6FF]">
            Inscriptions, check-in et feuilles de match sur téléphone comme sur grand écran.
          </p>
        </div>
      </section>

      {/* Une action principale + une action secondaire */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => (isSignedIn ? onCreateTournament() : onNavigate('account'))}
          className="ui-motion inline-flex min-h-[50px] w-full items-center justify-center rounded-[14px] bg-[#0071EC] px-6 text-[17px] font-semibold text-white hover:bg-[#005EC4] sm:w-auto sm:min-w-[210px]"
        >
          Créer un tournoi
        </button>
        <button
          type="button"
          onClick={() => onNavigate('tournaments')}
          className="ui-motion inline-flex min-h-[50px] w-full items-center justify-center rounded-[14px] border border-[var(--separator-strong)] bg-[var(--bg-surface)] px-6 text-[17px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] sm:w-auto sm:min-w-[160px]"
        >
          Rejoindre
        </button>
      </section>

      {/* Liste des tournois ouverts */}
      <section aria-labelledby="open-tournaments-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4 px-1">
          <h2
            id="open-tournaments-heading"
            className="text-[20px] font-bold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Tournois ouverts
          </h2>
          {publicTournaments.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="ui-motion inline-flex min-h-[44px] items-center rounded-[14px] px-2 text-[15px] font-medium text-[var(--accent-text)] hover:opacity-80"
            >
              Tout voir
            </button>
          )}
        </div>

        {loadingTournaments ? (
          <div className="rounded-[22px] bg-[var(--bg-surface)] p-6 text-[17px] text-[var(--text-secondary)]">
            Chargement des tournois…
          </div>
        ) : publicTournaments.length === 0 ? (
          <div className="flex flex-col items-start gap-4 rounded-[22px] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[17px] text-[var(--text-secondary)]">
              Aucun tournoi ouvert pour le moment.
            </p>
            <button
              type="button"
              onClick={() => (isSignedIn ? onCreateTournament() : onNavigate('account'))}
              className="ui-motion inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[14px] border border-[var(--separator-strong)] bg-[var(--bg-canvas)] px-5 text-[15px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
            >
              {isSignedIn ? 'Créer un tournoi' : 'Se connecter'}
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--separator)] overflow-hidden rounded-[22px] bg-[var(--bg-surface)]">
            {publicTournaments.map((t) => {
              const game = getGameById(t.gameId);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onOpenTournament(t.id)}
                    className="ui-motion flex min-h-[72px] w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[var(--bg-surface-secondary)]/55"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[17px] font-semibold text-[var(--text-primary)]">
                        {t.name}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] text-[var(--text-secondary)]">
                        <span>{game?.name ?? t.gameId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {t.teamSize}v{t.teamSize}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatUtcInLocalZone(t.startsAtUtc)}</span>
                      </div>
                      <div className="mt-1 text-[13px] font-medium text-[var(--text-secondary)] sm:hidden">
                        {commonText.tournamentStatuses[t.status]}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="hidden text-[14px] font-medium text-[var(--text-secondary)] sm:inline">
                        {commonText.tournamentStatuses[t.status]}
                      </span>
                      <ChevronRight
                        className="h-5 w-5 text-[var(--text-secondary)]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
