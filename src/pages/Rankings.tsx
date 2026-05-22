import { useEffect, useState } from 'react';
import { Trophy, Star, Users, ChevronUp, ChevronDown, Filter } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Player, Tournament, TournamentParticipant } from '../lib/database.types';
import { formatEventDate } from '../lib/dates';
import { t } from '../lib/i18n';

interface RankingsProps {
  onNavigate: (page: string, id?: string) => void;
}

interface PlayerRank extends Player {
  wins: number;
  losses: number;
  ties: number;
  tournamentsPlayed: number;
}

type SortKey = 'total_points' | 'wins' | 'tournamentsPlayed';

export default function Rankings({ onNavigate }: RankingsProps) {
  const [players, setPlayers] = useState<PlayerRank[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournament, setSelectedTournament] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('total_points');
  const [sortAsc, setSortAsc] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [playersRes, tournamentsRes, participantsRes] = await Promise.all([
        supabase.from('players').select('*'),
        supabase.from('tournaments').select('*').order('event_date', { ascending: false }),
        supabase.from('tournament_participants').select('*'),
      ]);

      const allPlayers = playersRes.data ?? [];
      const allParticipants = (participantsRes.data ?? []) as TournamentParticipant[];
      if (tournamentsRes.data) setTournaments(tournamentsRes.data);

      const ranked: PlayerRank[] = allPlayers.map(p => {
        const parts = allParticipants.filter(tp => tp.player_id === p.id);
        return {
          ...p,
          wins: parts.reduce((s, tp) => s + tp.wins, 0),
          losses: parts.reduce((s, tp) => s + tp.losses, 0),
          ties: parts.reduce((s, tp) => s + tp.ties, 0),
          tournamentsPlayed: parts.length,
        };
      });

      setPlayers(ranked);
      setLoading(false);
    }
    load();
  }, []);

  const filteredPlayers = () => {
    let list = [...players];

    if (selectedTournament !== 'all') {
      const parts = players.filter(p => {
        return true;
      });
      void parts;
    }

    return list.sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(false); }
  };

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sortKey !== k) return <ChevronUp className="w-3.5 h-3.5 text-gray-600" />;
    return sortAsc
      ? <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
      : <ChevronDown className="w-3.5 h-3.5 text-amber-400" />;
  };

  const medalColors = [
    'bg-amber-500 text-gray-950 shadow-md shadow-amber-500/40',
    'bg-gray-300 text-gray-900 shadow-md shadow-gray-300/20',
    'bg-amber-700 text-white shadow-md shadow-amber-700/30',
  ];

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const sorted = filteredPlayers();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center shadow-md shadow-amber-500/30">
            <Trophy className="w-5 h-5 text-gray-950" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">{t.rankings.title}</h1>
            <p className="text-gray-400 text-sm">{t.rankings.count(sorted.length)}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <select
            value={selectedTournament}
            onChange={e => setSelectedTournament(e.target.value)}
            className="bg-gray-800 border border-gray-700 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 transition-colors"
          >
            <option value="all">{t.common.allTournaments}</option>
            {tournaments.map(t => (
              <option key={t.id} value={t.id}>{t.name} ({formatEventDate(t.event_date)})</option>
            ))}
          </select>
        </div>
      </div>

      {/* Top 3 podium */}
      {sorted.length >= 3 && (
        <div className="grid grid-cols-3 gap-3 items-end">
          {[sorted[1], sorted[0], sorted[2]].map((player, podiumIdx) => {
            const rank = podiumIdx === 0 ? 2 : podiumIdx === 1 ? 1 : 3;
            const podiumOffset = ['mt-8', 'mt-0', 'mt-12'][podiumIdx];
            return (
              <button
                key={player.id}
                onClick={() => onNavigate('player', player.id)}
                className={`flex flex-col items-center gap-2 w-full rounded-xl bg-gray-900 border border-gray-800 hover:border-amber-500/40 transition-all duration-200 p-4 group overflow-hidden ${podiumOffset}`}
              >
                <div className="w-12 h-12 rounded-full bg-gray-700 overflow-hidden flex items-center justify-center flex-shrink-0 border-2 border-gray-600 group-hover:border-amber-500/50 transition-colors">
                  {player.photo_url ? (
                    <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                  ) : (
                    <Users className="w-6 h-6 text-gray-400" />
                  )}
                </div>
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${medalColors[rank - 1]}`}>
                  {rank}
                </div>
                <div className="text-center min-w-0 w-full">
                  <p className="text-white text-xs font-semibold truncate">{player.name}</p>
                  <p className="text-amber-400 text-sm font-bold">{player.total_points} {t.common.pts}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Rankings table */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-800">
              <th className="text-left text-gray-400 text-xs font-medium px-6 py-3 w-12">#</th>
              <th className="text-left text-gray-400 text-xs font-medium px-4 py-3">{t.common.duelist}</th>
              <th className="text-right text-gray-400 text-xs font-medium px-4 py-3">
                <button onClick={() => toggleSort('total_points')} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                  {t.common.points} <SortIcon k="total_points" />
                </button>
              </th>
              <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">
                <button onClick={() => toggleSort('wins')} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                  {t.common.wins} <SortIcon k="wins" />
                </button>
              </th>
              <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">{t.common.losses}</th>
              <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden md:table-cell">{t.common.ties}</th>
              <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden md:table-cell">
                <button onClick={() => toggleSort('tournamentsPlayed')} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                  {t.common.tournaments} <SortIcon k="tournamentsPlayed" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {sorted.length === 0 ? (
              <tr><td colSpan={7} className="text-center text-gray-500 py-12">{t.rankings.noDuelists}</td></tr>
            ) : sorted.map((player, i) => (
              <tr
                key={player.id}
                onClick={() => onNavigate('player', player.id)}
                className="hover:bg-gray-800/50 cursor-pointer transition-colors group"
              >
                <td className="px-6 py-4">
                  {i < 3 ? (
                    <span className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-bold ${medalColors[i]}`}>{i + 1}</span>
                  ) : (
                    <span className="text-gray-500 text-sm font-medium">{i + 1}</span>
                  )}
                </td>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-gray-700 overflow-hidden flex items-center justify-center flex-shrink-0">
                      {player.photo_url ? (
                        <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                      ) : (
                        <Users className="w-4 h-4 text-gray-400" />
                      )}
                    </div>
                    <span className="text-white font-medium group-hover:text-amber-400 transition-colors">{player.name}</span>
                  </div>
                </td>
                <td className="px-4 py-4 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-amber-400 font-bold">{player.total_points}</span>
                  </div>
                </td>
                <td className="px-4 py-4 text-right text-green-400 font-medium hidden sm:table-cell">{player.wins}</td>
                <td className="px-4 py-4 text-right text-red-400 font-medium hidden sm:table-cell">{player.losses}</td>
                <td className="px-4 py-4 text-right text-gray-400 font-medium hidden md:table-cell">{player.ties}</td>
                <td className="px-4 py-4 text-right text-gray-400 font-medium hidden md:table-cell">{player.tournamentsPlayed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
