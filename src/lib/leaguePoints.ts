import { supabase } from './supabase';
import { getMatchPoints, type MatchFormat } from './matchScoring';

export async function registerLeagueDuelResult(params: {
  duelId: string;
  seasonId: string;
  playerAId: string;
  playerBId: string;
  format: MatchFormat;
  winnerId: string;
  winnerGames: number;
  loserGames: number;
  playedAt?: string;
}) {
  const playedAt = params.playedAt ?? new Date().toISOString().slice(0, 10);

  const aWins = params.winnerId === params.playerAId ? params.winnerGames : params.loserGames;
  const bWins = params.winnerId === params.playerBId ? params.winnerGames : params.loserGames;

  const aPts = getMatchPoints(params.format, aWins, bWins);
  const bPts = getMatchPoints(params.format, bWins, aWins);

  await supabase
    .from('league_duels')
    .update({
      winner_id: params.winnerId,
      winner_games: params.winnerGames,
      loser_games: params.loserGames,
      status: 'completed',
      played_at: playedAt,
    })
    .eq('id', params.duelId);

  const [{ data: spA }, { data: spB }] = await Promise.all([
    supabase
      .from('season_participants')
      .select('*')
      .eq('season_id', params.seasonId)
      .eq('player_id', params.playerAId)
      .maybeSingle(),
    supabase
      .from('season_participants')
      .select('*')
      .eq('season_id', params.seasonId)
      .eq('player_id', params.playerBId)
      .maybeSingle(),
  ]);

  if (!spA || !spB) throw new Error('Season participants not found');

  const aWon = params.winnerId === params.playerAId;

  await Promise.all([
    supabase
      .from('season_participants')
      .update({
        points: spA.points + aPts,
        wins: spA.wins + (aWon ? 1 : 0),
        losses: spA.losses + (aWon ? 0 : 1),
      })
      .eq('season_id', params.seasonId)
      .eq('player_id', params.playerAId),
    supabase
      .from('season_participants')
      .update({
        points: spB.points + bPts,
        wins: spB.wins + (aWon ? 0 : 1),
        losses: spB.losses + (aWon ? 1 : 0),
      })
      .eq('season_id', params.seasonId)
      .eq('player_id', params.playerBId),
  ]);

  // Update cached points on players (league_points + total_points)
  const [{ data: pA }, { data: pB }] = await Promise.all([
    supabase.from('players').select('total_points, league_points').eq('id', params.playerAId).maybeSingle(),
    supabase.from('players').select('total_points, league_points').eq('id', params.playerBId).maybeSingle(),
  ]);

  if (!pA || !pB) throw new Error('Players not found');

  await Promise.all([
    supabase
      .from('players')
      .update({
        total_points: Math.max(0, pA.total_points + aPts),
        league_points: Math.max(0, (pA.league_points ?? 0) + aPts),
      })
      .eq('id', params.playerAId),
    supabase
      .from('players')
      .update({
        total_points: Math.max(0, pB.total_points + bPts),
        league_points: Math.max(0, (pB.league_points ?? 0) + bPts),
      })
      .eq('id', params.playerBId),
  ]);

  await supabase.from('point_transactions').insert([
    {
      player_id: params.playerAId,
      season_id: params.seasonId,
      points: aPts,
      reason: `Liga — duelo ${params.format === 'best-of-3' ? `${aWins}-${bWins}` : aWon ? 'Victoria' : 'Derrota'}`,
      source_type: 'league',
    },
    {
      player_id: params.playerBId,
      season_id: params.seasonId,
      points: bPts,
      reason: `Liga — duelo ${params.format === 'best-of-3' ? `${bWins}-${aWins}` : aWon ? 'Derrota' : 'Victoria'}`,
      source_type: 'league',
    },
  ]);
}

