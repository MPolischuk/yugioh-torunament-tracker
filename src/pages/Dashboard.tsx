import { useEffect, useState } from 'react';
import { Trophy, Swords, Users, TrendingUp, Star, Award } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Player, Tournament } from '../lib/database.types';
import { formatEventDate } from '../lib/dates';
import { t, tournamentFormatLabel, tournamentStatusLabel } from '../lib/i18n';

interface DashboardProps {
  onNavigate: (page: string, id?: string) => void;
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const [topPlayers, setTopPlayers] = useState<Player[]>([]);
  const [recentTournaments, setRecentTournaments] = useState<Tournament[]>([]);
  const [stats, setStats] = useState({ players: 0, tournaments: 0, activeTournaments: 0 });
  const [best, setBest] = useState<{ global: Player | null; local: Player | null; league: Player | null }>({
    global: null,
    local: null,
    league: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [playersRes, tournamentsRes, statsRes, bestGlobalRes, bestLocalRes, bestLeagueRes] = await Promise.all([
        supabase.from('players').select('*').order('total_points', { ascending: false }).limit(5),
        supabase.from('tournaments').select('*').order('event_date', { ascending: false }).limit(5),
        supabase.from('players').select('id', { count: 'exact', head: true }),
        supabase.from('players').select('*').order('total_points', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('players').select('*').order('local_points', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('players').select('*').order('league_points', { ascending: false }).limit(1).maybeSingle(),
      ]);

      if (playersRes.data) setTopPlayers(playersRes.data);
      if (tournamentsRes.data) setRecentTournaments(tournamentsRes.data);
      setBest({
        global: (bestGlobalRes.data as Player) ?? null,
        local: (bestLocalRes.data as Player) ?? null,
        league: (bestLeagueRes.data as Player) ?? null,
      });

      const activeTournaments = tournamentsRes.data?.filter(tor => tor.status === 'active').length ?? 0;
      setStats({
        players: statsRes.count ?? 0,
        tournaments: tournamentsRes.data?.length ?? 0,
        activeTournaments,
      });
      setLoading(false);
    }
    load();
  }, []);

  const formatStatus = (s: string) => {
    if (s === 'pending') return { label: tournamentStatusLabel('pending'), cls: 'bg-gray-700 text-gray-300' };
    if (s === 'active') return { label: tournamentStatusLabel('active'), cls: 'bg-green-500/20 text-green-400 border border-green-500/30' };
    return { label: tournamentStatusLabel('completed'), cls: 'bg-amber-500/20 text-amber-400 border border-amber-500/30' };
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const medalColors = ['text-amber-400', 'text-gray-300', 'text-amber-600'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800 border border-amber-500/20 p-8">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-amber-500/5 rounded-full translate-y-1/2 -translate-x-1/2" />
        <div className="relative">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-amber-500 rounded-xl flex items-center justify-center shadow-lg shadow-amber-500/30">
              <Swords className="w-6 h-6 text-gray-950" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">{t.dashboard.title}</h1>
              <p className="text-gray-400 text-sm">{t.dashboard.subtitle}</p>
            </div>
          </div>
          <p className="text-gray-300 max-w-lg">
            {t.dashboard.description}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: t.dashboard.statTotalDuelists, value: stats.players, Icon: Users, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
          { label: t.dashboard.statTournaments, value: stats.tournaments, Icon: Trophy, color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20' },
          { label: t.dashboard.statActiveTournaments, value: stats.activeTournaments, Icon: TrendingUp, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
        ].map(({ label, value, Icon, color, bg }) => (
          <div key={label} className={`rounded-xl border p-5 ${bg} bg-gray-900`}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-gray-400 text-sm font-medium">{label}</span>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <p className={`text-3xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Best duelists indicators */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { key: 'league' as const, title: 'Mejor — Liga' },
          { key: 'local' as const, title: 'Mejor — Local' },
          { key: 'global' as const, title: 'Mejor — Global' },
        ].map(({ key, title }) => {
          const p = best[key];
          const points =
            key === 'league' ? (p?.league_points ?? 0) :
            key === 'local' ? (p?.local_points ?? 0) :
            (p?.total_points ?? 0);
          return (
            <div key={key} className="bg-gray-900 rounded-xl border border-gray-800 p-5">
              <div className="text-gray-400 text-xs font-medium">{title}</div>
              {!p ? (
                <div className="text-gray-500 text-sm mt-2">Sin actividad aún</div>
              ) : (
                <div className="flex items-center gap-3 mt-3">
                  <div className="w-10 h-10 rounded-full bg-gray-700 overflow-hidden flex items-center justify-center flex-shrink-0">
                    {p.photo_url ? (
                      <img src={p.photo_url} alt={p.name} className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-5 h-5 text-gray-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-white font-semibold truncate">{p.name}</div>
                    <div className="text-amber-400 text-sm font-bold">{points} {t.common.pts}</div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-400" />
              <h2 className="text-white font-semibold">{t.dashboard.topDuelists}</h2>
            </div>
            <button
              onClick={() => onNavigate('rankings')}
              className="text-amber-400 text-sm hover:text-amber-300 transition-colors"
            >
              {t.common.viewAll}
            </button>
          </div>
          <div className="divide-y divide-gray-800">
            {topPlayers.length === 0 ? (
              <div className="px-6 py-8 text-center text-gray-500">{t.dashboard.noPlayers}</div>
            ) : topPlayers.map((player, i) => (
              <button
                key={player.id}
                onClick={() => onNavigate('player', player.id)}
                className="w-full flex items-center gap-4 px-6 py-4 hover:bg-gray-800/50 transition-colors text-left group"
              >
                <span className={`w-6 text-center font-bold text-sm ${medalColors[i] ?? 'text-gray-500'}`}>
                  {i + 1}
                </span>
                <div className="w-10 h-10 rounded-full bg-gray-700 overflow-hidden flex items-center justify-center flex-shrink-0">
                  {player.photo_url ? (
                    <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                  ) : (
                    <Users className="w-5 h-5 text-gray-400" />
                  )}
                </div>
                <span className="flex-1 text-white font-medium group-hover:text-amber-400 transition-colors">{player.name}</span>
                <div className="flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-amber-400 font-bold">{player.total_points}</span>
                  <span className="text-gray-500 text-xs">{t.common.pts}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
            <div className="flex items-center gap-2">
              <Swords className="w-5 h-5 text-amber-400" />
              <h2 className="text-white font-semibold">{t.dashboard.recentTournaments}</h2>
            </div>
            <button
              onClick={() => onNavigate('tournaments')}
              className="text-amber-400 text-sm hover:text-amber-300 transition-colors"
            >
              {t.common.viewAll}
            </button>
          </div>
          <div className="divide-y divide-gray-800">
            {recentTournaments.length === 0 ? (
              <div className="px-6 py-8 text-center text-gray-500">{t.dashboard.noTournaments}</div>
            ) : recentTournaments.map(tor => {
              const s = formatStatus(tor.status);
              return (
                <button
                  key={tor.id}
                  onClick={() => onNavigate('tournament', tor.id)}
                  className="w-full flex items-center gap-4 px-6 py-4 hover:bg-gray-800/50 transition-colors text-left group"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium group-hover:text-amber-400 transition-colors truncate">{tor.name}</p>
                    <p className="text-gray-500 text-xs mt-0.5">
                      {formatEventDate(tor.event_date)} · {tournamentFormatLabel(tor.format)}
                      {tor.current_round > 0 && ` · ${t.common.round} ${tor.current_round}`}
                    </p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium flex-shrink-0 ${s.cls}`}>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
