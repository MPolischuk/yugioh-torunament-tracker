import { useState } from 'react';
import Navigation from './components/Navigation';
import Dashboard from './pages/Dashboard';
import Players from './pages/Players';
import PlayerProfile from './pages/PlayerProfile';
import Tournaments from './pages/Tournaments';
import TournamentDetail from './pages/TournamentDetail';
import Rankings from './pages/Rankings';

type Page = 'dashboard' | 'players' | 'tournaments' | 'rankings' | 'player' | 'tournament';

interface NavState {
  page: Page;
  id?: string;
}

export default function App() {
  const [nav, setNav] = useState<NavState>({ page: 'dashboard' });

  function navigate(page: string, id?: string) {
    setNav({ page: page as Page, id });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const topLevelPage = (['dashboard', 'players', 'tournaments', 'rankings'] as Page[]).includes(nav.page)
    ? nav.page as 'dashboard' | 'players' | 'tournaments' | 'rankings'
    : nav.page === 'player' ? 'players' : 'tournaments';

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <Navigation currentPage={topLevelPage} onNavigate={p => navigate(p)} />
      <main>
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
        {nav.page === 'rankings' && <Rankings onNavigate={navigate} />}
      </main>
    </div>
  );
}
