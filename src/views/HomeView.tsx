import { useEffect, useState } from 'react';
import {
  Award,
  ChevronRight,
  Download,
  LayoutGrid,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { getGameById } from '../data/gamesCatalog';
import { formatUtcInLocalZone } from '../domain/tournamentLifecycle';
import type { TournamentDoc } from '../domain/types';
import { listPublicTournaments } from '../firebase/arenaService';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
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
  const { locale } = useLocale();
  const ui = getUiText(locale);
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

  const quickLinks: {
    route: AppRoute;
    title: string;
    desc: string;
    Icon: typeof LayoutGrid;
  }[] = [
    {
      route: 'spaces',
      title: ui.nav.spaces,
      desc: ui.home.quickLinksSpacesDesc,
      Icon: LayoutGrid,
    },
    {
      route: 'rankings',
      title: ui.nav.rankings,
      desc: ui.home.quickLinksRankingsDesc,
      Icon: Award,
    },
    {
      route: 'organizers',
      title: ui.nav.organizers,
      desc: ui.home.quickLinksOrganizersDesc,
      Icon: Users,
    },
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Stadium midnight-navy hero banner with subtle pitch lines */}
      <section className="relative overflow-hidden rounded-[22px] border border-[var(--separator)] bg-[#0B1E5B] px-6 py-8 text-white sm:px-8 sm:py-10 lg:px-10 lg:py-12">
        <svg
          aria-hidden="true"
          viewBox="0 0 900 300"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <g fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5">
            <rect x="28" y="22" width="844" height="256" rx="4" />
            <line x1="450" y1="22" x2="450" y2="278" />
            <circle cx="450" cy="150" r="60" />
            <circle cx="450" cy="150" r="3" fill="rgba(255,255,255,0.28)" stroke="none" />
            <rect x="28" y="76" width="108" height="148" />
            <rect x="28" y="112" width="44" height="76" />
            <rect x="764" y="76" width="108" height="148" />
            <rect x="828" y="112" width="44" height="76" />
            <path d="M136 118 A44 44 0 0 1 136 182" />
            <path d="M764 118 A44 44 0 0 0 764 182" />
          </g>
        </svg>

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-[13px] font-semibold tracking-wide text-[#CBD8FF]">
              {ui.home.eyebrow}
            </p>
            <h1 className="mt-2 text-[32px] font-bold leading-[1.1] tracking-[-0.025em] text-white sm:text-[42px]">
              {ui.home.title}
            </h1>
            <p className="mt-3 text-[16px] leading-[1.5] text-[#DCE6FF] sm:text-[17px]">
              {ui.home.subtitle}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
            <button
              type="button"
              onClick={() => (isSignedIn ? onCreateTournament() : onNavigate('account'))}
              className="ui-motion inline-flex min-h-[48px] w-full items-center justify-center whitespace-nowrap rounded-[14px] bg-[#2563EB] px-6 text-[16px] font-semibold text-white hover:bg-[#1D4ED8] sm:w-auto"
            >
              {ui.home.createBtn}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="ui-motion inline-flex min-h-[48px] w-full items-center justify-center whitespace-nowrap rounded-[14px] border border-white/25 bg-[#07133B] px-6 text-[16px] font-semibold text-white hover:bg-[#102466] sm:w-auto"
            >
              {ui.home.joinBtn}
            </button>
          </div>
        </div>
      </section>

      {/* Real capability strip (unboxed icons, zero invented metrics) */}
      <section className="grid gap-3 sm:grid-cols-3">
        {[
          { Icon: Trophy, label: ui.home.quickStatsFormats },
          { Icon: ShieldCheck, label: ui.home.quickStatsMatchRoom },
          { Icon: Download, label: ui.home.quickStatsOffline },
        ].map(({ Icon, label }) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-[16px] border border-[var(--separator)] bg-[var(--bg-surface)] px-4 py-3.5 text-[14px] font-medium text-[var(--text-primary)]"
          >
            <Icon className="h-4 w-4 shrink-0 text-[#F5B700]" aria-hidden="true" />
            <span>{label}</span>
          </div>
        ))}
      </section>

      {/* Open tournaments */}
      <section aria-labelledby="open-tournaments-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4 px-1">
          <h2
            id="open-tournaments-heading"
            className="text-[22px] font-bold tracking-[-0.015em] text-[var(--text-primary)]"
          >
            {ui.home.openTournamentsTitle}
          </h2>
          {publicTournaments.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="ui-motion inline-flex min-h-[44px] items-center rounded-[12px] px-2 text-[14px] font-semibold text-[var(--accent-text)] hover:opacity-80"
            >
              {ui.home.seeAll}
            </button>
          )}
        </div>

        {loadingTournaments ? (
          <div className="rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 text-[15px] text-[var(--text-secondary)]">
            {ui.home.loading}
          </div>
        ) : publicTournaments.length === 0 ? (
          <div className="flex flex-col items-start gap-4 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[16px] text-[var(--text-secondary)]">{ui.home.emptyText}</p>
            <button
              type="button"
              onClick={() => (isSignedIn ? onCreateTournament() : onNavigate('account'))}
              className="ui-motion inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent)] px-5 text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              {isSignedIn ? ui.home.createBtn : ui.home.emptySignIn}
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--separator)] overflow-hidden rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)]">
            {publicTournaments.map((t) => {
              const game = getGameById(t.gameId);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onOpenTournament(t.id)}
                    className="ui-motion flex min-h-[74px] w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[var(--bg-surface-secondary)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[17px] font-semibold text-[var(--text-primary)]">
                        {t.name}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--text-secondary)]">
                        <span className="font-medium text-[var(--text-primary)]">
                          {game?.name ?? t.gameId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {t.teamSize}v{t.teamSize}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{ui.tournaments.formats[t.format]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatUtcInLocalZone(t.startsAtUtc)}</span>
                      </div>
                      <div className="mt-1 text-[12px] font-semibold text-[var(--accent-text)] sm:hidden">
                        {ui.tournaments.statuses[t.status]}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="hidden text-[13px] font-semibold text-[var(--accent-text)] sm:inline">
                        {ui.tournaments.statuses[t.status]}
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

      {/* Quick access */}
      <section aria-labelledby="quick-links-heading" className="space-y-3">
        <h2
          id="quick-links-heading"
          className="px-1 text-[20px] font-bold tracking-[-0.015em] text-[var(--text-primary)]"
        >
          {ui.home.quickLinksTitle}
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          {quickLinks.map(({ route, title, desc, Icon }) => (
            <button
              key={route}
              type="button"
              onClick={() => onNavigate(route)}
              className="ui-motion flex items-start justify-between gap-3 rounded-[20px] border border-[var(--separator)] bg-[var(--bg-surface)] p-5 text-left hover:border-[var(--separator-strong)] hover:bg-[var(--bg-surface-secondary)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[16px] font-semibold text-[var(--text-primary)]">
                  <Icon className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                  <span>{title}</span>
                </div>
                <p className="mt-1.5 text-[14px] leading-snug text-[var(--text-secondary)]">
                  {desc}
                </p>
              </div>
              <ChevronRight
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
