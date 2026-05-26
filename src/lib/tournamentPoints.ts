import { supabase } from './supabase';

type OutcomeDelta = { wins: number; losses: number; ties: number };

async function decrementPlayerLocalPoints(playerId: string, points: number) {
  const { data: player } = await supabase
    .from('players')
    .select('total_points, local_points')
    .eq('id', playerId)
    .maybeSingle();

  if (!player) return;

  await supabase
    .from('players')
    .update({
      total_points: Math.max(0, player.total_points - points),
      local_points: Math.max(0, (player.local_points ?? 0) - points),
    })
    .eq('id', playerId);
}

function outcomeDeltaFromWinnerSide(winnerSide: 'a' | 'b' | 'tie' | null, forSide: 'a' | 'b'): OutcomeDelta {
  if (winnerSide === 'tie') return { wins: 0, losses: 0, ties: 1 };
  if (winnerSide === null) return { wins: 0, losses: 0, ties: 0 };
  if (winnerSide === forSide) return { wins: 1, losses: 0, ties: 0 };
  return { wins: 0, losses: 1, ties: 0 };
}

/** Revierte puntos y estadísticas de un duelo registrado. */
export async function revertMatchPoints(matchId: string, tournamentId: string) {
  const [{ data: match }, { data: txs }, { data: parts }] = await Promise.all([
    supabase
      .from('matches')
      .select('id, team_a_player1, team_a_player2, team_b_player1, team_b_player2, winner_side')
      .eq('id', matchId)
      .maybeSingle(),
    supabase
      .from('point_transactions')
      .select('player_id, points')
      .eq('match_id', matchId)
      .eq('source_type', 'local_tournament'),
    supabase
      .from('tournament_participants')
      .select('id, player_id, points_earned, wins, losses, ties')
      .eq('tournament_id', tournamentId),
  ]);

  if (match && parts?.length) {
    const aPlayers = [match.team_a_player1, match.team_a_player2].filter(Boolean) as string[];
    const bPlayers = [match.team_b_player1, match.team_b_player2].filter(Boolean) as string[];

    const pointsByPlayer = new Map<string, number>();
    for (const tx of txs ?? []) {
      pointsByPlayer.set(tx.player_id, (pointsByPlayer.get(tx.player_id) ?? 0) + tx.points);
    }

    for (const [playerId, points] of pointsByPlayer) {
      await decrementPlayerLocalPoints(playerId, points);

      const part = parts.find(p => p.player_id === playerId);
      if (!part) continue;

      const delta =
        aPlayers.includes(playerId)
          ? outcomeDeltaFromWinnerSide(match.winner_side as 'a' | 'b' | 'tie' | null, 'a')
          : bPlayers.includes(playerId)
            ? outcomeDeltaFromWinnerSide(match.winner_side as 'a' | 'b' | 'tie' | null, 'b')
            : { wins: 0, losses: 0, ties: 0 };

      await supabase
        .from('tournament_participants')
        .update({
          points_earned: Math.max(0, part.points_earned - points),
          wins: Math.max(0, part.wins - delta.wins),
          losses: Math.max(0, part.losses - delta.losses),
          ties: Math.max(0, part.ties - delta.ties),
        })
        .eq('id', part.id);
    }
  }

  await supabase.from('point_transactions').delete().eq('match_id', matchId).eq('source_type', 'local_tournament');
  await supabase.from('match_duels').delete().eq('match_id', matchId);
  await supabase
    .from('matches')
    .update({ winner_side: null, winner_games: null, loser_games: null, status: 'pending' })
    .eq('id', matchId);
}

/** Revierte todos los puntos del torneo antes de eliminarlo. */
export async function revertTournamentPoints(tournamentId: string) {
  const [{ data: txs }, { data: parts }] = await Promise.all([
    supabase
      .from('point_transactions')
      .select('player_id, points')
      .eq('tournament_id', tournamentId)
      .eq('source_type', 'local_tournament'),
    supabase
      .from('tournament_participants')
      .select('id')
      .eq('tournament_id', tournamentId),
  ]);

  const pointsByPlayer = new Map<string, number>();
  for (const tx of txs ?? []) {
    pointsByPlayer.set(tx.player_id, (pointsByPlayer.get(tx.player_id) ?? 0) + tx.points);
  }
  for (const [playerId, points] of pointsByPlayer) {
    await decrementPlayerLocalPoints(playerId, points);
  }

  for (const p of parts ?? []) {
    await supabase
      .from('tournament_participants')
      .update({ points_earned: 0, wins: 0, losses: 0, ties: 0 })
      .eq('id', p.id);
  }

  await supabase.from('point_transactions').delete().eq('tournament_id', tournamentId).eq('source_type', 'local_tournament');
}
