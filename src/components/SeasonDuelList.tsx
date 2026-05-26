import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import type { LeagueDuel, Player } from '../lib/database.types';
import type { MatchFormat } from '../lib/matchScoring';
import LeagueDuelRecorder from './LeagueDuelRecorder';
import { t } from '../lib/i18n';

type DuelFilter = 'all' | 'pending' | 'completed';

export default function SeasonDuelList(props: {
  duels: LeagueDuel[];
  playersById: Map<string, Player>;
  format: MatchFormat;
  seasonId: string;
  canEdit: boolean;
  recordingDuelId: string | null;
  onStartRecord: (duelId: string) => void;
  onCancelRecord: () => void;
  onRecorded: () => void;
  onNavigatePlayer: (id: string) => void;
}) {
  const [filter, setFilter] = useState<DuelFilter>('pending');

  const filtered = useMemo(() => {
    const list = props.duels.filter(d => {
      if (filter === 'pending') return d.status === 'pending';
      if (filter === 'completed') return d.status === 'completed';
      return true;
    });
    return list.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return (b.played_at ?? b.created_at).localeCompare(a.played_at ?? a.created_at);
    });
  }, [props.duels, filter]);

  const pendingCount = props.duels.filter(d => d.status === 'pending').length;
  const completedCount = props.duels.length - pendingCount;

  function playerName(id: string) {
    return props.playersById.get(id)?.name ?? t.common.unknown;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([
          { key: 'pending' as const, label: `Pendientes (${pendingCount})` },
          { key: 'completed' as const, label: `Jugados (${completedCount})` },
          { key: 'all' as const, label: `Todos (${props.duels.length})` },
        ]).map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === key
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                : 'bg-gray-800 text-gray-400 hover:text-white border border-gray-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-gray-500 text-sm">
          {filter === 'pending' ? 'No hay duelos pendientes.' : 'Sin duelos en este filtro.'}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(d => {
            const isRecording = props.recordingDuelId === d.id;
            const nameA = playerName(d.player_a_id);
            const nameB = playerName(d.player_b_id);
            const winnerName = d.winner_id ? playerName(d.winner_id) : null;

            return (
              <div
                key={d.id}
                id={`duel-${d.id}`}
                className={`scroll-mt-24 bg-gray-950/40 border rounded-lg overflow-hidden transition-colors ${
                  d.status === 'completed'
                    ? 'border-gray-800'
                    : isRecording
                      ? 'border-amber-500/50'
                      : 'border-gray-800'
                }`}
              >
                <div className="p-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => props.onNavigatePlayer(d.player_a_id)}
                      className={`flex-1 text-left text-sm font-semibold truncate hover:text-amber-400 transition-colors ${
                        d.winner_id === d.player_a_id ? 'text-green-400' : d.winner_id ? 'text-gray-500' : 'text-white'
                      }`}
                    >
                      {nameA}
                    </button>

                    <div className="flex-shrink-0 text-center">
                      {d.status === 'completed' && d.winner_games != null && d.loser_games != null ? (
                        <span className="text-amber-400 text-xs font-bold">
                          {d.winner_id === d.player_a_id
                            ? `${d.winner_games}-${d.loser_games}`
                            : `${d.loser_games}-${d.winner_games}`}
                        </span>
                      ) : (
                        <span className="text-gray-500 text-sm font-bold">{t.common.vs}</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => props.onNavigatePlayer(d.player_b_id)}
                      className={`flex-1 text-right text-sm font-semibold truncate hover:text-amber-400 transition-colors ${
                        d.winner_id === d.player_b_id ? 'text-green-400' : d.winner_id ? 'text-gray-500' : 'text-white'
                      }`}
                    >
                      {nameB}
                    </button>

                    {props.canEdit && d.status === 'pending' && !isRecording && (
                      <button
                        type="button"
                        onClick={() => props.onStartRecord(d.id)}
                        className="flex-shrink-0 flex items-center gap-1 text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors"
                      >
                        <Play className="w-3 h-3" /> {t.tournaments.recordMatch}
                      </button>
                    )}
                  </div>

                  {d.status === 'completed' && winnerName && (
                    <p className="text-gray-500 text-xs mt-2 text-center">
                      Ganador: <span className="text-amber-400">{winnerName}</span>
                      {d.played_at && <span className="ml-2">· {d.played_at}</span>}
                    </p>
                  )}
                </div>

                {props.canEdit && isRecording && (
                  <LeagueDuelRecorder
                    duel={d}
                    playerAName={nameA}
                    playerBName={nameB}
                    format={props.format}
                    seasonId={props.seasonId}
                    onCancel={props.onCancelRecord}
                    onSuccess={props.onRecorded}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
