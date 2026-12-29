import type { ReactNode } from 'react';
import { Home, Trophy, User } from 'lucide-react';
import { commonText } from '../i18n/common';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineBanner } from './OfflineBanner';

export type AppRoute =
  | 'home'
  | 'tournaments'
  | 'rankings'
  | 'spaces'
  | 'organizers'
  | 'payments'
  | 'account';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  userDisplayName: string | null;
  children: ReactNode;
}

type PrimaryTab = 'home' | 'tournaments' | 'account';

const PRIMARY_TABS: { id: PrimaryTab; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: commonText.nav.home, Icon: Home },
  { id: 'tournaments', label: commonText.nav.tournaments, Icon: Trophy },
  { id: 'account', label: 'Profil', Icon: User },
];

function resolvePrimaryTab(route: AppRoute): PrimaryTab {
  if (route === 'home') return 'home';
  if (route === 'tournaments') return 'tournaments';
  return 'account';
}

export function AppShell({ activeRoute, onNavigate, userDisplayName, children }: AppShellProps) {
  const activeTab = resolvePrimaryTab(activeRoute);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[14px] focus:bg-[var(--accent)] focus:px-4 focus:py-3 focus:text-[15px] focus:font-semibold focus:text-white"
      >
        {commonText.skipToContent}
      </a>

      {/* Colonne de navigation gauche (ordinateur) avec effet verre flouté */}
      <aside
        aria-label="Navigation principale"
        className="nav-glass sticky top-0 z-30 hidden h-screen w-[248px] shrink-0 flex-col justify-between border-r border-[var(--separator)] px-4 py-6 lg:flex"
      >
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="ui-motion flex min-h-[44px] w-full items-center rounded-[14px] px-3 text-left text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]"
          >
            {commonText.brand}
          </button>

          <nav className="space-y-2">
            {PRIMARY_TABS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`ui-motion flex min-h-[48px] w-full items-center gap-3 rounded-[14px] px-3 text-left text-[17px] ${
                    isActive
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--accent-text)]'
                      : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]'
                  }`}
                >
                  <Icon
                    className="h-5 w-5 shrink-0"
                    strokeWidth={isActive ? 2.25 : 1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-4">
          <PWAInstallButton />
          <div className="border-t border-[var(--separator)] px-3 pt-4">
            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
              {userDisplayName ?? 'Non connecté'}
            </p>
            <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
              Devise : FCFA
            </p>
          </div>
        </div>
      </aside>

      {/* Zone de contenu principale */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main
          id="main-content"
          className="mx-auto w-full max-w-4xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8"
        >
          {children}
        </main>
      </div>

      {/* Barre de navigation basse (téléphone) avec effet verre flouté */}
      <nav
        aria-label="Navigation mobile"
        className="nav-glass fixed bottom-0 left-0 right-0 z-30 grid h-[64px] grid-cols-3 border-t border-[var(--separator)] px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {PRIMARY_TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`ui-motion flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[14px] text-[12px] leading-none ${
                isActive
                  ? 'font-semibold text-[var(--accent-text)]'
                  : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon
                className="h-5 w-5 shrink-0"
                strokeWidth={isActive ? 2.25 : 1.75}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineBanner />
    </div>
  );
}
