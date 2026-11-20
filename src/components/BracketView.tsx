import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { createBracket, getTournament, recordBracketResult } from '../lib/api';
import type { BracketMatch, Player, TournamentParticipant } from '../lib/database.types';
import { generateBracket } from '../lib/bracketGenerator';

function groupByRound(matches: BracketMatch[]) {
  const map = new Map<number, BracketMatch[]>();
  for (const m of matches) {
    const list = map.get(m.round) ?? [];
    list.push(m);
    map.set(m.round, list);
  }
  return [...map.entries()].sort((a, b) => b[0] - a[0]);
}

export default function BracketView(props: {
  tournamentId: string;
  canEdit: boolean;
  participants: (TournamentParticipant & { player: Player })[];
}) {
  const [matches, setMatches] = useState<BracketMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const playerById = useMemo(() => new Map(props.participants.map(p => [p.player_id, p.player])), [props.participants]);

  useEffect(() => { void load(); }, [props.tournamentId]);

  async function load() {
    setLoading(true);
    try {
      const detail = await getTournament(props.tournamentId);
      setMatches(detail.bracket);
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }

  async function createIfNeeded() {
    if (matches.length > 0) return;
    setCreating(true);

    // seed by total_points desc
    const seeded = [...props.participants]
      .sort((a, b) => (b.player.total_points ?? 0) - (a.player.total_points ?? 0))
      .map(p => p.player_id);

    const seeds = generateBracket(seeded);
    try {
      await createBracket(props.tournamentId, seeds);
      await load();
    } finally {
      setCreating(false);
    }
  }

  async function completeMatch(matchId: string, winnerId: string) {
    await recordBracketResult(matchId, winnerId);
    await load();
  }

  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const grouped = groupByRound(matches);

  return (
    <div className="space-y-4">
      {props.canEdit && matches.length === 0 && (
        <button
          onClick={createIfNeeded}
          disabled={creating}
          className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
        >
          <CheckCircle2 className="w-4 h-4" /> {creating ? 'Generando...' : 'Generar bracket'}
        </button>
      )}

      {matches.length === 0 ? (
        <div className="text-gray-500">Aún no hay bracket generado.</div>
      ) : (
        grouped.map(([round, rms]) => (
          <div key={round} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <div className="text-white font-semibold mb-3">Ronda {round}</div>
            <div className="space-y-2">
              {rms
                .slice()
                .sort((a, b) => a.position - b.position)
                .map(m => {
                  const a = m.player_a_id ? playerById.get(m.player_a_id)?.name ?? 'Desconocido' : '—';
                  const b = m.player_b_id ? playerById.get(m.player_b_id)?.name ?? 'Desconocido' : '—';
                  const winner = m.winner_id ? playerById.get(m.winner_id)?.name ?? 'Desconocido' : null;
                  return (
                    <div key={m.id} className="bg-gray-950/40 border border-gray-800 rounded-lg p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-gray-300 text-sm">
                          <span className="text-gray-400 mr-2">#{m.position}</span>
                          {a} <span className="text-gray-500 mx-2">vs</span> {b}
                        </div>
                        {winner ? (
                          <div className="text-amber-400 text-sm font-medium">Ganador: {winner}</div>
                        ) : (
                          props.canEdit && (
                            <div className="flex gap-2">
                              {m.player_a_id && (
                                <button
                                  onClick={() => { void completeMatch(m.id, m.player_a_id!); }}
                                  className="text-xs px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20"
                                >
                                  Gana A
                                </button>
                              )}
                              {m.player_b_id && (
                                <button
                                  onClick={() => { void completeMatch(m.id, m.player_b_id!); }}
                                  className="text-xs px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20"
                                >
                                  Gana B
                                </button>
                              )}
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

