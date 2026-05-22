import { Trophy, Users, Swords, BarChart2, Menu, X } from 'lucide-react';
import { useState } from 'react';

type Page = 'dashboard' | 'players' | 'tournaments' | 'rankings';

interface NavigationProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
}

const navItems: { id: Page; label: string; Icon: typeof Trophy }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: BarChart2 },
  { id: 'players', label: 'Players', Icon: Users },
  { id: 'tournaments', label: 'Tournaments', Icon: Swords },
  { id: 'rankings', label: 'Rankings', Icon: Trophy },
];

export default function Navigation({ currentPage, onNavigate }: NavigationProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 bg-gray-950 border-b border-amber-500/20 shadow-lg shadow-black/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center shadow-md shadow-amber-500/30">
                <Swords className="w-5 h-5 text-gray-950" />
              </div>
              <div>
                <span className="text-white font-bold text-lg tracking-tight leading-none block">Yu-Gi-Oh</span>
                <span className="text-amber-400 text-xs font-medium tracking-wider uppercase">Tournament Tracker</span>
              </div>
            </div>

            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-1">
              {navItems.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => onNavigate(id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    currentPage === id
                      ? 'bg-amber-500 text-gray-950 shadow-md shadow-amber-500/30'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>

            {/* Mobile menu button */}
            <button
              className="md:hidden text-gray-400 hover:text-white p-2 rounded-lg hover:bg-gray-800 transition-colors"
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="md:hidden border-t border-gray-800 bg-gray-950 px-4 py-3 space-y-1">
            {navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => { onNavigate(id); setMobileOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 ${
                  currentPage === id
                    ? 'bg-amber-500 text-gray-950'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        )}
      </nav>
      <div className="h-16" />
    </>
  );
}
