import type { Player } from '../lib/database.types';

export interface StandingsRow {
  player: Player;
  points: number;
  wins: number;
  losses: number;
}

export default function LeagueStandings({ rows }: { rows: StandingsRow[] }) {
  if (rows.length === 0) {
    return <div className="text-gray-500 text-sm">Sin datos.</div>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-800">
      <table className="w-full">
        <thead className="bg-gray-900">
          <tr>
            <th className="text-left text-gray-400 text-xs font-medium px-4 py-3">#</th>
            <th className="text-left text-gray-400 text-xs font-medium px-4 py-3">Duelista</th>
            <th className="text-right text-gray-400 text-xs font-medium px-4 py-3">Puntos</th>
            <th className="text-right text-gray-400 text-xs font-medium px-4 py-3">V</th>
            <th className="text-right text-gray-400 text-xs font-medium px-4 py-3">D</th>
          </tr>
        </thead>
        <tbody className="bg-gray-950/40">
          {rows.map((r, idx) => (
            <tr key={r.player.id} className="border-t border-gray-800">
              <td className="px-4 py-3 text-gray-500 text-sm">{idx + 1}</td>
              <td className="px-4 py-3 text-white text-sm font-medium">{r.player.name}</td>
              <td className="px-4 py-3 text-right text-amber-400 font-bold">{r.points}</td>
              <td className="px-4 py-3 text-right text-gray-300 text-sm">{r.wins}</td>
              <td className="px-4 py-3 text-right text-gray-300 text-sm">{r.losses}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

