import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { BracketMatch, Player, TournamentParticipant } from '../lib/database.types';
import { getMatchPoints } from '../lib/matchScoring';
import { generateBracket, getNextMatchSlot } from '../lib/bracketGenerator';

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
  format: '1v1' | 'best-of-3' | '2v2';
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
    const { data } = await supabase
      .from('bracket_matches')
      .select('*')
      .eq('tournament_id', props.tournamentId)
      .order('round', { ascending: false })
      .order('position', { ascending: true });
    setMatches((data ?? []) as BracketMatch[]);
    setLoading(false);
  }

  async function createIfNeeded() {
    if (matches.length > 0) return;
    setCreating(true);

    // seed by total_points desc
    const seeded = [...props.participants]
      .sort((a, b) => (b.player.total_points ?? 0) - (a.player.total_points ?? 0))
      .map(p => p.player_id);

    const seeds = generateBracket(seeded);
    await supabase.from('bracket_matches').insert(
      seeds.map(s => ({
        tournament_id: props.tournamentId,
        round: s.round,
        position: s.position,
        player_a_id: s.player_a_id,
        player_b_id: s.player_b_id,
        is_bye: s.is_bye,
        status: 'pending',
      })),
    );

    setCreating(false);
    await load();

    // auto-complete byes (advance single player)
    const byeMatches = seeds.filter(s => s.is_bye && (s.player_a_id || s.player_b_id));
    for (const bm of byeMatches) {
      const winnerId = bm.player_a_id ?? bm.player_b_id!;
      await completeMatch(winnerId, bm.round, bm.position, true);
    }
    await load();
  }

  async function applyPoints(winnerId: string, loserId: string | null) {
    const format = props.format === 'best-of-3' ? 'best-of-3' : 'best-of-1';
    const winnerPoints = format === 'best-of-3' ? getMatchPoints(format, 2, 0) : getMatchPoints(format, 1, 0);
    const loserPoints = loserId ? (format === 'best-of-3' ? getMatchPoints(format, 0, 2) : getMatchPoints(format, 0, 1)) : 0;

    const winnerPart = props.participants.find(p => p.player_id === winnerId);
    const loserPart = loserId ? props.participants.find(p => p.player_id === loserId) : null;
    if (!winnerPart) return;

    await supabase.from('tournament_participants').update({
      points_earned: winnerPart.points_earned + winnerPoints,
      wins: winnerPart.wins + 1,
    }).eq('id', winnerPart.id);

    await supabase.from('players').update({
      total_points: winnerPart.player.total_points + winnerPoints,
      local_points: (winnerPart.player.local_points ?? 0) + winnerPoints,
    }).eq('id', winnerId);

    await supabase.from('point_transactions').insert({
      player_id: winnerId,
      tournament_id: props.tournamentId,
      match_id: null,
      points: winnerPoints,
      reason: 'Eliminación — victoria',
      source_type: 'local_tournament',
    });

    if (loserId && loserPart) {
      await supabase.from('tournament_participants').update({
        points_earned: loserPart.points_earned + loserPoints,
        losses: loserPart.losses + 1,
      }).eq('id', loserPart.id);

      await supabase.from('players').update({
        total_points: loserPart.player.total_points + loserPoints,
        local_points: (loserPart.player.local_points ?? 0) + loserPoints,
      }).eq('id', loserId);

      if (loserPoints !== 0) {
        await supabase.from('point_transactions').insert({
          player_id: loserId,
          tournament_id: props.tournamentId,
          match_id: null,
          points: loserPoints,
          reason: 'Eliminación — derrota',
          source_type: 'local_tournament',
        });
      }
    }
  }

  async function completeMatch(winnerId: string, round: number, position: number, isBye = false) {
    const current = matches.find(m => m.round === round && m.position === position);
    const loserId = current
      ? (current.player_a_id === winnerId ? current.player_b_id : current.player_b_id === winnerId ? current.player_a_id : null)
      : null;

    await supabase
      .from('bracket_matches')
      .update({ winner_id: winnerId, status: 'completed' })
      .eq('tournament_id', props.tournamentId)
      .eq('round', round)
      .eq('position', position);

    if (!isBye) {
      await applyPoints(winnerId, loserId);
    }

    // advance
    const next = getNextMatchSlot(round, position);
    if (next.round >= 1) {
      const patch: Partial<BracketMatch> = next.side === 'a' ? { player_a_id: winnerId } : { player_b_id: winnerId };
      await supabase
        .from('bracket_matches')
        .update(patch)
        .eq('tournament_id', props.tournamentId)
        .eq('round', next.round)
        .eq('position', next.position);
    }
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
                                  onClick={async () => { await completeMatch(m.player_a_id!, m.round, m.position); await load(); }}
                                  className="text-xs px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20"
                                >
                                  Gana A
                                </button>
                              )}
                              {m.player_b_id && (
                                <button
                                  onClick={async () => { await completeMatch(m.player_b_id!, m.round, m.position); await load(); }}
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

