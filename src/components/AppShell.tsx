import type { ReactNode } from 'react';
import { Award, Home, LayoutGrid, Trophy, User } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { getUiText } from '../i18n/ui';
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

type PrimaryTab = 'home' | 'tournaments' | 'rankings' | 'spaces' | 'account';

function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  const ui = getUiText(locale);
  return (
    <div
      role="group"
      aria-label={ui.nav.langSwitchLabel}
      className="inline-flex shrink-0 items-center rounded-[12px] border border-[var(--separator-strong)] bg-[var(--bg-surface)] p-0.5"
    >
      {(['fr', 'en'] as const).map((lang) => {
        const active = locale === lang;
        return (
          <button
            key={lang}
            type="button"
            onClick={() => setLocale(lang)}
            aria-pressed={active}
            className={`ui-motion min-h-[34px] min-w-[40px] rounded-[10px] px-2.5 text-[12px] font-semibold uppercase tracking-wide ${
              active
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {lang}
          </button>
        );
      })}
    </div>
  );
}

function resolvePrimaryTab(route: AppRoute): PrimaryTab {
  if (route === 'home') return 'home';
  if (route === 'tournaments') return 'tournaments';
  if (route === 'rankings') return 'rankings';
  if (route === 'spaces') return 'spaces';
  return 'account';
}

export function AppShell({ activeRoute, onNavigate, userDisplayName, children }: AppShellProps) {
  const { locale } = useLocale();
  const ui = getUiText(locale);
  const activeTab = resolvePrimaryTab(activeRoute);

  const navItems: { id: PrimaryTab; label: string; Icon: typeof Home }[] = [
    { id: 'home', label: ui.nav.home, Icon: Home },
    { id: 'tournaments', label: ui.nav.tournaments, Icon: Trophy },
    { id: 'rankings', label: ui.nav.rankings, Icon: Award },
    { id: 'spaces', label: ui.nav.spaces, Icon: LayoutGrid },
    { id: 'account', label: ui.nav.profile, Icon: User },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[14px] focus:bg-[var(--accent)] focus:px-4 focus:py-3 focus:text-[15px] focus:font-semibold focus:text-white"
      >
        {ui.skipToContent}
      </a>

      {/* Clean stadium top header with EN/FR switcher */}
      <header className="nav-glass sticky top-0 z-30 border-b border-[var(--separator)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-16 lg:gap-8 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)] ui-motion hover:text-[var(--accent-text)]"
          >
            <Trophy className="h-5 w-5 shrink-0 text-[#F5B700]" aria-hidden="true" />
            <span>{ui.brand}</span>
          </button>

          <nav
            aria-label={ui.nav.desktopNavLabel}
            className="hidden items-center gap-1 lg:flex"
          >
            {navItems.map(({ id, label }) => {
              const isActive = activeTab === id && id !== 'account';
              if (id === 'account') return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`ui-motion min-h-[40px] shrink-0 whitespace-nowrap rounded-[12px] px-3.5 text-[14px] font-medium ${
                    isActive
                      ? 'bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <LanguageSwitcher />
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className={`ui-motion hidden min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[12px] px-3.5 text-[14px] font-semibold lg:inline-flex ${
                activeRoute === 'account'
                  ? 'bg-[var(--bg-surface-secondary)] text-[var(--text-primary)] border border-[var(--separator-strong)]'
                  : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
              }`}
            >
              <User className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="max-w-[140px] truncate">
                {userDisplayName ?? ui.nav.profile}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-14 lg:pt-8"
      >
        {children}
      </main>

      <footer className="hidden border-t border-[var(--separator)] lg:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-8 py-5 text-[13px] text-[var(--text-secondary)]">
          <span>
            {ui.brand} · {ui.nav.currencyLabel}
          </span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('organizers')}
              className="ui-motion hover:text-[var(--text-primary)]"
            >
              {ui.nav.organizers}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('rankings')}
              className="ui-motion hover:text-[var(--text-primary)]"
            >
              {ui.nav.rankings}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="ui-motion hover:text-[var(--text-primary)]"
            >
              {ui.nav.payments}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile bottom thumb navigation */}
      <nav
        aria-label={ui.nav.mobileNavLabel}
        className="nav-glass fixed bottom-0 left-0 right-0 z-30 grid h-[64px] grid-cols-5 border-t border-[var(--separator)] px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {navItems.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`ui-motion flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[12px] text-[12px] leading-none ${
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
              <span className="whitespace-nowrap">
                {id === 'spaces' ? (locale === 'en' ? 'Spaces' : 'Espaces') : label}
              </span>
            </button>
          );
        })}
      </nav>

      <OfflineBanner />
    </div>
  );
}
