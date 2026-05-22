import { supabase } from './supabase';

interface ParticipantStats {
  id: string;
  player_id: string;
  points_earned: number;
  wins: number;
  losses: number;
  ties: number;
}

function outcomeDeltaFromPoints(points: number) {
  if (points === 3) return { wins: 1, losses: 0, ties: 0 };
  if (points === 1) return { wins: 0, losses: 0, ties: 1 };
  return { wins: 0, losses: 1, ties: 0 };
}

async function revertPointTransactions(
  txs: { player_id: string; points: number }[],
  participants: ParticipantStats[],
) {
  const byPlayer = new Map<string, { points: number; wins: number; losses: number; ties: number }>();

  for (const tx of txs) {
    const cur = byPlayer.get(tx.player_id) ?? { points: 0, wins: 0, losses: 0, ties: 0 };
    const delta = outcomeDeltaFromPoints(tx.points);
    cur.points += tx.points;
    cur.wins += delta.wins;
    cur.losses += delta.losses;
    cur.ties += delta.ties;
    byPlayer.set(tx.player_id, cur);
  }

  for (const [playerId, delta] of byPlayer) {
    const { data: player } = await supabase
      .from('players')
      .select('total_points')
      .eq('id', playerId)
      .maybeSingle();

    if (player) {
      await supabase
        .from('players')
        .update({ total_points: Math.max(0, player.total_points - delta.points) })
        .eq('id', playerId);
    }

    const part = participants.find(p => p.player_id === playerId);
    if (part) {
      await supabase
        .from('tournament_participants')
        .update({
          points_earned: Math.max(0, part.points_earned - delta.points),
          wins: Math.max(0, part.wins - delta.wins),
          losses: Math.max(0, part.losses - delta.losses),
          ties: Math.max(0, part.ties - delta.ties),
        })
        .eq('id', part.id);
    }
  }
}

/** Revierte puntos y estadísticas de un duelo registrado. */
export async function revertMatchPoints(matchId: string, tournamentId: string) {
  const { data: txs } = await supabase
    .from('point_transactions')
    .select('player_id, points')
    .eq('match_id', matchId);

  const { data: parts } = await supabase
    .from('tournament_participants')
    .select('id, player_id, points_earned, wins, losses, ties')
    .eq('tournament_id', tournamentId);

  if (txs?.length && parts?.length) {
    await revertPointTransactions(txs, parts);
  }

  await supabase.from('point_transactions').delete().eq('match_id', matchId);
  await supabase.from('match_duels').delete().eq('match_id', matchId);
  await supabase
    .from('matches')
    .update({ winner_side: null, status: 'pending' })
    .eq('id', matchId);
}

/** Revierte todos los puntos del torneo antes de eliminarlo. */
export async function revertTournamentPoints(tournamentId: string) {
  const { data: txs } = await supabase
    .from('point_transactions')
    .select('player_id, points')
    .eq('tournament_id', tournamentId);

  const { data: parts } = await supabase
    .from('tournament_participants')
    .select('id, player_id, points_earned, wins, losses, ties')
    .eq('tournament_id', tournamentId);

  if (txs?.length && parts?.length) {
    await revertPointTransactions(txs, parts);
  }

  await supabase.from('point_transactions').delete().eq('tournament_id', tournamentId);
}
