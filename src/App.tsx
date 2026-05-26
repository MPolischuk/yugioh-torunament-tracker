import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Navigation from './components/Navigation';
import ReadOnlyBanner from './components/ReadOnlyBanner';
import Dashboard from './pages/Dashboard';
import Players from './pages/Players';
import PlayerProfile from './pages/PlayerProfile';
import Tournaments from './pages/Tournaments';
import TournamentDetail from './pages/TournamentDetail';
import Rankings from './pages/Rankings';
import Leagues from './pages/Leagues';
import LeagueDetail from './pages/LeagueDetail';
import SeasonDetail from './pages/SeasonDetail';
import Login from './pages/Login';
import InstallPwaPrompt from './components/InstallPwaPrompt';

type Page =
  | 'dashboard'
  | 'players'
  | 'tournaments'
  | 'leagues'
  | 'rankings'
  | 'player'
  | 'tournament'
  | 'league'
  | 'season'
  | 'login';

interface NavState {
  page: Page;
  id?: string;
}

function AppContent() {
  const [nav, setNav] = useState<NavState>({ page: 'dashboard' });
  const { canEdit, loading: authLoading } = useAuth();

  function navigate(page: string, id?: string) {
    setNav({ page: page as Page, id });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const topLevelPage = (['dashboard', 'players', 'tournaments', 'leagues', 'rankings'] as Page[]).includes(nav.page)
    ? nav.page as 'dashboard' | 'players' | 'tournaments' | 'leagues' | 'rankings'
    : nav.page === 'player'
      ? 'players'
      : nav.page === 'league' || nav.page === 'season'
        ? 'leagues'
        : nav.page === 'login'
          ? 'dashboard'
          : 'tournaments';

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <Navigation
        currentPage={topLevelPage}
        onNavigate={p => navigate(p)}
        onLogin={() => navigate('login')}
      />
      {!canEdit && nav.page !== 'login' && <ReadOnlyBanner />}
      <main>
        {nav.page === 'login' && (
          <Login
            onBack={() => navigate('dashboard')}
            onSuccess={() => navigate('dashboard')}
          />
        )}
        {nav.page === 'dashboard' && <Dashboard onNavigate={navigate} />}
        {nav.page === 'players' && <Players onNavigate={navigate} />}
        {nav.page === 'player' && nav.id && (
          <PlayerProfile
            playerId={nav.id}
            onBack={() => navigate('players')}
          />
        )}
        {nav.page === 'tournaments' && <Tournaments onNavigate={navigate} />}
        {nav.page === 'tournament' && nav.id && (
          <TournamentDetail
            tournamentId={nav.id}
            onBack={() => navigate('tournaments')}
            onNavigatePlayer={id => navigate('player', id)}
          />
        )}
        {nav.page === 'leagues' && <Leagues onNavigate={navigate} />}
        {nav.page === 'league' && nav.id && (
          <LeagueDetail
            leagueId={nav.id}
            onBack={() => navigate('leagues')}
            onNavigateSeason={id => navigate('season', id)}
          />
        )}
        {nav.page === 'season' && nav.id && (
          <SeasonDetail
            seasonId={nav.id}
            onBack={() => navigate('leagues')}
            onNavigatePlayer={id => navigate('player', id)}
          />
        )}
        {nav.page === 'rankings' && <Rankings onNavigate={navigate} />}
      </main>
      <InstallPwaPrompt />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
