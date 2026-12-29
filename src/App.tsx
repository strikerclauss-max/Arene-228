import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, testFirestoreConnection } from './firebase/config';
import { listOwnedSpaces } from './firebase/arenaService';
import type { SpaceDoc } from './domain/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell, type AppRoute } from './components/AppShell';
import { CreateTournamentModal } from './components/CreateTournamentModal';
import { HomeView } from './views/HomeView';
import { TournamentsView } from './views/TournamentsView';
import { TournamentDetailView } from './views/TournamentDetailView';
import { RankingsView } from './views/RankingsView';
import { OrganizersView } from './views/OrganizersView';
import { SpacesView } from './views/SpacesView';
import { PaymentsView } from './views/PaymentsView';
import { AccountView } from './views/AccountView';

function readInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'home';
  const params = new URLSearchParams(window.location.search);
  if (params.get('tournament')) return 'tournaments';
  const param = params.get('view');
  if (
    param === 'tournaments' ||
    param === 'rankings' ||
    param === 'spaces' ||
    param === 'organizers' ||
    param === 'payments' ||
    param === 'account'
  ) {
    return param;
  }
  return 'home';
}

function readIsEmbed(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('embed') === '1';
}

function readInitialTournamentId(): string | null {
  if (typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.search).get('tournament');
  return id && id.trim() ? id.trim() : null;
}

function syncUrl(route: AppRoute, tournamentId: string | null) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (tournamentId) {
    url.searchParams.set('view', 'tournaments');
    url.searchParams.set('tournament', tournamentId);
  } else {
    url.searchParams.delete('tournament');
    if (route === 'home') {
      url.searchParams.delete('view');
    } else {
      url.searchParams.set('view', route);
    }
  }
  window.history.replaceState({}, '', url.toString());
}

export default function App() {
  const [activeRoute, setActiveRoute] = useState<AppRoute>(readInitialRoute);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(
    readInitialTournamentId,
  );
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [ownedSpaces, setOwnedSpaces] = useState<SpaceDoc[]>([]);
  const [showCreateTournament, setShowCreateTournament] = useState(false);
  const [defaultSpaceIdForWizard, setDefaultSpaceIdForWizard] = useState<string | undefined>(
    undefined,
  );
  const [autoOpenSpaceCreate, setAutoOpenSpaceCreate] = useState(false);

  useEffect(() => {
    void testFirestoreConnection();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshOwnedSpaces = useCallback(async (uid: string) => {
    try {
      const list = await listOwnedSpaces(uid);
      setOwnedSpaces(list);
    } catch {
      setOwnedSpaces([]);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void refreshOwnedSpaces(user.uid);
    } else {
      setOwnedSpaces([]);
    }
  }, [user, refreshOwnedSpaces]);

  const handleNavigate = (route: AppRoute) => {
    setActiveRoute(route);
    setSelectedTournamentId(null);
    syncUrl(route, null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenTournament = (tournamentId: string) => {
    setActiveRoute('tournaments');
    setSelectedTournamentId(tournamentId);
    syncUrl('tournaments', tournamentId);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenCreateTournament = (spaceId?: string) => {
    if (!user) {
      handleNavigate('account');
      return;
    }
    setDefaultSpaceIdForWizard(spaceId);
    void refreshOwnedSpaces(user.uid);
    setShowCreateTournament(true);
  };

  const handleNeedSpace = () => {
    setShowCreateTournament(false);
    setAutoOpenSpaceCreate(true);
    handleNavigate('spaces');
  };

  if (readIsEmbed() && selectedTournamentId) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen bg-[var(--bg-canvas)] p-4 text-[var(--text-primary)]">
          <TournamentDetailView
            tournamentId={selectedTournamentId}
            user={null}
            onBack={() => handleNavigate('tournaments')}
            onRequireSignIn={() => handleNavigate('account')}
          />
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        userDisplayName={user?.displayName ?? null}
      >
        {activeRoute === 'home' && (
          <HomeView
            isSignedIn={Boolean(user)}
            onNavigate={handleNavigate}
            onOpenTournament={handleOpenTournament}
            onCreateTournament={() => handleOpenCreateTournament()}
          />
        )}

        {activeRoute === 'tournaments' &&
          (selectedTournamentId ? (
            <TournamentDetailView
              tournamentId={selectedTournamentId}
              user={user}
              onBack={() => handleNavigate('tournaments')}
              onRequireSignIn={() => handleNavigate('account')}
              onOpenTournament={handleOpenTournament}
            />
          ) : (
            <TournamentsView
              user={user}
              onNavigate={handleNavigate}
              onOpenTournament={handleOpenTournament}
              onCreateTournament={() => handleOpenCreateTournament()}
            />
          ))}

        {activeRoute === 'rankings' && (
          <RankingsView
            user={user}
            ownedSpaces={ownedSpaces}
            onRequireSignIn={() => handleNavigate('account')}
          />
        )}

        {activeRoute === 'organizers' && (
          <OrganizersView
            user={user}
            onNavigate={handleNavigate}
            onCreateSpace={handleNeedSpace}
          />
        )}

        {activeRoute === 'spaces' && (
          <SpacesView
            user={user}
            onNavigate={handleNavigate}
            onOpenTournament={handleOpenTournament}
            onCreateTournamentForSpace={(spaceId) => handleOpenCreateTournament(spaceId)}
            autoOpenCreate={autoOpenSpaceCreate}
            onConsumeAutoCreate={() => setAutoOpenSpaceCreate(false)}
          />
        )}

        {activeRoute === 'payments' && <PaymentsView onNavigate={handleNavigate} />}

        {activeRoute === 'account' && (
          <AccountView authReady={authReady} user={user} onNavigate={handleNavigate} />
        )}
      </AppShell>

      {showCreateTournament && user && (
        <CreateTournamentModal
          ownerId={user.uid}
          spaces={ownedSpaces}
          defaultSpaceId={defaultSpaceIdForWizard}
          onClose={() => setShowCreateTournament(false)}
          onCreated={(newTournamentId) => {
            setShowCreateTournament(false);
            handleOpenTournament(newTournamentId);
          }}
          onNeedSpace={handleNeedSpace}
        />
      )}
    </ErrorBoundary>
  );
}
