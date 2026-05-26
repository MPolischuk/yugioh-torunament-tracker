import { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft, Users, Swords, Plus, X, Check, Shuffle, Trophy,
  Star, Play, AlertCircle, Trash2, Pencil
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Tournament, Player, TournamentParticipant, Match, MatchDuel, Deck } from '../lib/database.types';
import { formatEventDate } from '../lib/dates';
import { t, tournamentFormatLabel, tournamentStatusLabel } from '../lib/i18n';
import { revertMatchPoints, revertTournamentPoints } from '../lib/tournamentPoints';
import { getMatchPoints, type MatchFormat } from '../lib/matchScoring';
import BracketView from '../components/BracketView';

interface TournamentDetailProps {
  tournamentId: string;
  onBack: () => void;
  onNavigatePlayer: (id: string) => void;
}

interface ParticipantWithPlayer extends TournamentParticipant {
  player: Player;
  deck: Deck | null;
}

interface MatchWithPlayers extends Match {
  player_a1: Player;
  player_a2: Player | null;
  player_b1: Player;
  player_b2: Player | null;
  duels: MatchDuel[];
}

function toMatchFormat(tournamentFormat: Tournament['format']): MatchFormat {
  return tournamentFormat === 'best-of-3' ? 'best-of-3' : 'best-of-1';
}

export default function TournamentDetail({ tournamentId, onBack, onNavigatePlayer }: TournamentDetailProps) {
  const { canEdit } = useAuth();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [participants, setParticipants] = useState<ParticipantWithPlayer[]>([]);
  const [matches, setMatches] = useState<MatchWithPlayers[]>([]);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'participants' | 'matches' | 'bracket' | 'standings'>('participants');
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [selectedDeckId, setSelectedDeckId] = useState('');
  const [playerDecks, setPlayerDecks] = useState<Deck[]>([]);
  const [recordingMatch, setRecordingMatch] = useState<string | null>(null);
  const [duelResults, setDuelResults] = useState<Record<number, 'a' | 'b' | 'tie'>>({});
  const [generating, setGenerating] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [correctingMatchId, setCorrectingMatchId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [tRes, pRes, mRes, allPRes] = await Promise.all([
      supabase.from('tournaments').select('*').eq('id', tournamentId).maybeSingle(),
      supabase.from('tournament_participants')
        .select('*, player:players(*), deck:decks(*)')
        .eq('tournament_id', tournamentId),
      supabase.from('matches')
        .select('*')
        .eq('tournament_id', tournamentId)
        .order('round', { ascending: true }),
      supabase.from('players').select('*').order('name'),
    ]);

    setTournament(tRes.data);
    setParticipants((pRes.data ?? []) as ParticipantWithPlayer[]);
    setAllPlayers(allPRes.data ?? []);

    // Load duels for each match
    const matchList = mRes.data ?? [];
    if (matchList.length > 0) {
      const { data: duels } = await supabase
        .from('match_duels')
        .select('*')
        .in('match_id', matchList.map(m => m.id));

      const playerIds = new Set<string>();
      matchList.forEach(m => {
        playerIds.add(m.team_a_player1);
        playerIds.add(m.team_b_player1);
        if (m.team_a_player2) playerIds.add(m.team_a_player2);
        if (m.team_b_player2) playerIds.add(m.team_b_player2);
      });

      const { data: matchPlayers } = await supabase
        .from('players')
        .select('*')
        .in('id', Array.from(playerIds));

      const playerMap = new Map((matchPlayers ?? []).map(p => [p.id, p]));
      const duelMap = new Map<string, MatchDuel[]>();
      (duels ?? []).forEach(d => {
        if (!duelMap.has(d.match_id)) duelMap.set(d.match_id, []);
        duelMap.get(d.match_id)!.push(d);
      });

      setMatches(matchList.map(m => ({
        ...m,
        player_a1: playerMap.get(m.team_a_player1)!,
        player_a2: m.team_a_player2 ? playerMap.get(m.team_a_player2) ?? null : null,
        player_b1: playerMap.get(m.team_b_player1)!,
        player_b2: m.team_b_player2 ? playerMap.get(m.team_b_player2) ?? null : null,
        duels: (duelMap.get(m.id) ?? []).sort((a, b) => a.duel_number - b.duel_number),
      })));
    } else {
      setMatches([]);
    }

    setLoading(false);
  }, [tournamentId]);

  useEffect(() => { load(); }, [load]);

  async function loadPlayerDecks(pid: string) {
    const { data } = await supabase.from('decks').select('*').eq('player_id', pid);
    setPlayerDecks(data ?? []);
    setSelectedDeckId('');
  }

  async function addParticipant() {
    if (!selectedPlayerId || !tournament) return;
    await supabase.from('tournament_participants').insert({
      tournament_id: tournament.id,
      player_id: selectedPlayerId,
      deck_id: selectedDeckId || null,
    });
    setShowAddPlayer(false);
    setSelectedPlayerId('');
    setSelectedDeckId('');
    setPlayerDecks([]);
    load();
  }

  async function removeParticipant(participantId: string) {
    await supabase.from('tournament_participants').delete().eq('id', participantId);
    load();
  }

  async function startTournament() {
    if (!tournament) return;
    await supabase.from('tournaments').update({ status: 'active' }).eq('id', tournament.id);
    if (tournament.competition_mode === 'elimination') {
      setTab('bracket');
      load();
      return;
    }
    await generateNextRound(true);
  }

  // Smart matchmaking: pair players by consecutive wins / performance
  function smartPairings(parts: ParticipantWithPlayer[], existingMatches: MatchWithPlayers[]): [string, string][] {
    const sorted = [...parts].sort((a, b) => {
      // Primary: points earned in this tournament
      const pointsDiff = b.points_earned - a.points_earned;
      if (pointsDiff !== 0) return pointsDiff;
      // Secondary: wins
      return b.wins - a.wins;
    });

    // Track who played who in this tournament
    const matchedPairs = new Set<string>();
    existingMatches.forEach(m => {
      matchedPairs.add(`${m.team_a_player1}-${m.team_b_player1}`);
      matchedPairs.add(`${m.team_b_player1}-${m.team_a_player1}`);
    });

    const paired = new Set<string>();
    const pairings: [string, string][] = [];

    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      if (paired.has(a.player_id)) continue;

      // Find closest ranked unpaired opponent not already matched
      let bestMatch: ParticipantWithPlayer | null = null;
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        if (paired.has(b.player_id)) continue;
        const key = `${a.player_id}-${b.player_id}`;
        if (!matchedPairs.has(key)) {
          bestMatch = b;
          break;
        }
      }
      // Fallback: allow rematches if no fresh opponent available
      if (!bestMatch) {
        for (let j = i + 1; j < sorted.length; j++) {
          const b = sorted[j];
          if (!paired.has(b.player_id)) { bestMatch = b; break; }
        }
      }

      if (bestMatch) {
        pairings.push([a.player_id, bestMatch.player_id]);
        paired.add(a.player_id);
        paired.add(bestMatch.player_id);
      } else if (sorted.length % 2 !== 0) {
        // Bye for odd player
        pairings.push([a.player_id, '__bye__']);
        paired.add(a.player_id);
      }
    }

    return pairings;
  }

  async function generateNextRound(isStart = false) {
    if (!tournament) return;
    setGenerating(true);

    const currentTournament = isStart ? { ...tournament, status: 'active' as const, current_round: 0 } : tournament;
    const nextRound = currentTournament.current_round + 1;
    const pairings = smartPairings(participants, matches);

    for (const [a, b] of pairings) {
      if (b === '__bye__') {
        // Give bye player points automatically (counts as a win)
        const part = participants.find(p => p.player_id === a);
        if (part) {
          const format = toMatchFormat(currentTournament.format);
          const byePoints = format === 'best-of-3' ? getMatchPoints(format, 2, 0) : getMatchPoints(format, 1, 0);
          await supabase.from('tournament_participants').update({
            points_earned: part.points_earned + byePoints,
            wins: part.wins + 1,
          }).eq('id', part.id);
          await supabase.from('players').update({
            total_points: part.player.total_points + byePoints,
            local_points: (part.player.local_points ?? 0) + byePoints,
          }).eq('id', a);
          await supabase.from('point_transactions').insert({
            player_id: a,
            tournament_id: tournament.id,
            points: byePoints,
            reason: `${t.tournaments.byePoints} ${nextRound}`,
            source_type: 'local_tournament',
          });
        }
        continue;
      }
      await supabase.from('matches').insert({
        tournament_id: tournament.id,
        round: nextRound,
        team_a_player1: a,
        team_b_player1: b,
      });
    }

    await supabase.from('tournaments').update({
      current_round: nextRound,
      status: 'active',
    }).eq('id', tournament.id);

    setGenerating(false);
    setTab('matches');
    load();
  }

  async function fetchParticipantsFresh() {
    const { data } = await supabase
      .from('tournament_participants')
      .select('*, player:players(*), deck:decks(*)')
      .eq('tournament_id', tournamentId);
    return (data ?? []) as ParticipantWithPlayer[];
  }

  function startRecordMatch(matchId: string) {
    setCorrectingMatchId(null);
    setDuelResults({});
    setRecordingMatch(matchId);
  }

  function startCorrectMatch(match: MatchWithPlayers) {
    const initial: Record<number, 'a' | 'b' | 'tie'> = {};
    if (tournament?.format === 'best-of-3') {
      for (const d of match.duels) {
        if (d.winner_side) initial[d.duel_number] = d.winner_side;
      }
    } else if (match.winner_side) {
      initial[1] = match.winner_side;
    }
    setCorrectingMatchId(match.id);
    setDuelResults(initial);
    setRecordingMatch(match.id);
  }

  function cancelRecord() {
    setRecordingMatch(null);
    setCorrectingMatchId(null);
    setDuelResults({});
  }

  async function recordMatchResult(match: MatchWithPlayers) {
    if (!tournament) return;
    const currentTournament = tournament;

    const isCorrection = match.status === 'completed';
    if (isCorrection) {
      await revertMatchPoints(match.id, tournament.id);
    }

    const activeParticipants = isCorrection ? await fetchParticipantsFresh() : participants;

    let winner: 'a' | 'b' | 'tie';
    let winnerGames: number | null = null;
    let loserGames: number | null = null;

    if (tournament.format === 'best-of-3') {
      // Count duel wins
      const aWins = Object.values(duelResults).filter(v => v === 'a').length;
      const bWins = Object.values(duelResults).filter(v => v === 'b').length;
      if (aWins >= 2) winner = 'a';
      else if (bWins >= 2) winner = 'b';
      else winner = 'tie';

      if (winner === 'a') {
        winnerGames = aWins;
        loserGames = bWins;
      } else if (winner === 'b') {
        winnerGames = bWins;
        loserGames = aWins;
      }
    } else {
      winner = duelResults[1] ?? 'tie';
    }

    // Save duel results
    if (tournament.format === 'best-of-3') {
      for (const [duelNum, result] of Object.entries(duelResults)) {
        await supabase.from('match_duels').insert({
          match_id: match.id,
          duel_number: parseInt(duelNum),
          winner_side: result,
        });
      }
    }

    // Update match
    await supabase.from('matches').update({
      winner_side: winner,
      winner_games: winnerGames,
      loser_games: loserGames,
      status: 'completed',
    }).eq('id', match.id);

    // Award points
    const is2v2 = tournament.format === '2v2';
    const aPlayers = [match.team_a_player1, ...(is2v2 && match.player_a2 ? [match.team_a_player2!] : [])];
    const bPlayers = [match.team_b_player1, ...(is2v2 && match.player_b2 ? [match.team_b_player2!] : [])];

    async function awardPoints(playerIds: string[], pts: number, outcome: 'win' | 'loss' | 'tie') {
      for (const pid of playerIds) {
        const part = activeParticipants.find(p => p.player_id === pid);
        if (!part) continue;
        const updates: Partial<TournamentParticipant> = {
          points_earned: part.points_earned + pts,
          wins: outcome === 'win' ? part.wins + 1 : part.wins,
          losses: outcome === 'loss' ? part.losses + 1 : part.losses,
          ties: outcome === 'tie' ? part.ties + 1 : part.ties,
        };
        await supabase.from('tournament_participants').update(updates).eq('id', part.id);
        const playerData = part.player;
        await supabase.from('players').update({
          total_points: Math.max(0, playerData.total_points + pts),
          local_points: Math.max(0, (playerData.local_points ?? 0) + pts),
        }).eq('id', pid);
        await supabase.from('point_transactions').insert({
          player_id: pid,
          tournament_id: currentTournament.id,
          match_id: match.id,
          points: pts,
          reason: outcome === 'win'
            ? t.pointReason.win(match.round)
            : outcome === 'tie'
              ? t.pointReason.tie(match.round)
              : t.pointReason.loss(match.round),
          source_type: 'local_tournament',
        });
      }
    }

    const format = toMatchFormat(currentTournament.format);

    if (winner === 'a') {
      const aWins = currentTournament.format === 'best-of-3' ? Object.values(duelResults).filter(v => v === 'a').length : 1;
      const bWins = currentTournament.format === 'best-of-3' ? Object.values(duelResults).filter(v => v === 'b').length : 0;
      await awardPoints(aPlayers, getMatchPoints(format, aWins, bWins), 'win');
      await awardPoints(bPlayers, getMatchPoints(format, bWins, aWins), 'loss');
    } else if (winner === 'b') {
      const aWins = currentTournament.format === 'best-of-3' ? Object.values(duelResults).filter(v => v === 'a').length : 0;
      const bWins = currentTournament.format === 'best-of-3' ? Object.values(duelResults).filter(v => v === 'b').length : 1;
      await awardPoints(bPlayers, getMatchPoints(format, bWins, aWins), 'win');
      await awardPoints(aPlayers, getMatchPoints(format, aWins, bWins), 'loss');
    } else {
      // tie in local tournaments: 0 points to both
      await awardPoints(aPlayers, 0, 'tie');
      await awardPoints(bPlayers, 0, 'tie');
    }

    setRecordingMatch(null);
    setCorrectingMatchId(null);
    setDuelResults({});
    load();
  }

  async function deleteTournament() {
    if (!tournament) return;
    setDeleting(true);
    await revertTournamentPoints(tournament.id);
    await supabase.from('tournaments').delete().eq('id', tournament.id);
    setDeleting(false);
    setShowDeleteConfirm(false);
    onBack();
  }

  async function completeTournament() {
    if (!tournament) return;
    await supabase.from('tournaments').update({ status: 'completed' }).eq('id', tournament.id);
    load();
  }

  const availablePlayers = allPlayers.filter(
    p => !participants.some(part => part.player_id === p.id)
  );

  const roundGroups = matches.reduce<Record<number, MatchWithPlayers[]>>((acc, m) => {
    if (!acc[m.round]) acc[m.round] = [];
    acc[m.round].push(m);
    return acc;
  }, {});

  const allCurrentRoundComplete = tournament
    ? tournament.current_round > 0 && (roundGroups[tournament.current_round] ?? []).every(m => m.status === 'completed')
    : false;

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!tournament) return (
    <div className="text-center py-16 text-gray-500">{t.tournaments.notFound}</div>
  );

  const statusConfig = {
    pending: 'bg-gray-700 text-gray-300',
    active: 'bg-green-500/15 text-green-400 border border-green-500/30',
    completed: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm">
        <ArrowLeft className="w-4 h-4" /> {t.tournaments.back}
      </button>

      {/* Header */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold text-white">{tournament.name}</h1>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${statusConfig[tournament.status]}`}>
                {tournamentStatusLabel(tournament.status)}
              </span>
            </div>
            <div className="flex items-center gap-4 text-gray-400 text-sm flex-wrap">
              <span>{formatEventDate(tournament.event_date)}</span>
              <span>{tournamentFormatLabel(tournament.format)}</span>
              <span>{t.tournaments.participants(participants.length)}</span>
              {tournament.current_round > 0 && <span>{t.common.round} {tournament.current_round}</span>}
            </div>
          </div>
          {canEdit && (
            <div className="flex gap-2 flex-wrap">
              {tournament.status === 'pending' && participants.length >= 2 && (
                <button
                  onClick={startTournament}
                  className="flex items-center gap-2 bg-green-500 hover:bg-green-400 text-white font-semibold px-4 py-2 rounded-lg transition-colors text-sm shadow-md shadow-green-500/20"
                >
                  <Play className="w-4 h-4" /> {t.tournaments.start}
                </button>
              )}
              {tournament.status === 'active' && allCurrentRoundComplete && (
                <button
                  onClick={() => generateNextRound()}
                  disabled={generating}
                  className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
                >
                  <Shuffle className="w-4 h-4" /> {generating ? t.common.generating : t.tournaments.nextRound}
                </button>
              )}
              {tournament.status === 'active' && (
                <button
                  onClick={completeTournament}
                  className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors text-sm"
                >
                  <Trophy className="w-4 h-4" /> {t.tournaments.end}
                </button>
              )}
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="flex items-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 px-4 py-2 rounded-lg transition-colors text-sm"
              >
                <Trash2 className="w-4 h-4" /> {t.tournaments.deleteTournament}
              </button>
            </div>
          )}
        </div>

        {canEdit && tournament.status === 'pending' && participants.length < 2 && (
          <div className="mt-4 flex items-center gap-2 text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-4 py-3 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {t.tournaments.needParticipants}
          </div>
        )}
      </div>

      {showDeleteConfirm && (
        <div className="bg-gray-900 border border-red-500/40 rounded-xl p-5 space-y-4">
          <h3 className="text-white font-semibold">{t.tournaments.deleteTournamentTitle}</h3>
          <p className="text-gray-400 text-sm">{t.tournaments.deleteTournamentWarning}</p>
          <p className="text-white text-sm font-medium">{tournament.name}</p>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => setShowDeleteConfirm(false)}
              disabled={deleting}
              className="text-gray-400 hover:text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm"
            >
              {t.common.cancel}
            </button>
            <button
              onClick={deleteTournament}
              disabled={deleting}
              className="flex items-center gap-2 bg-red-500 hover:bg-red-400 disabled:opacity-50 text-white font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? t.tournaments.deleting : t.tournaments.deleteTournamentConfirm}
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-900 p-1 rounded-xl border border-gray-800">
        {(tournament.competition_mode === 'elimination'
          ? (['participants', 'bracket', 'standings'] as const)
          : (['participants', 'matches', 'standings'] as const)
        ).map(tabKey => (
          <button
            key={tabKey}
            onClick={() => setTab(tabKey)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
              tab === tabKey ? 'bg-amber-500 text-gray-950 shadow-md shadow-amber-500/20' : 'text-gray-400 hover:text-white'
            }`}
          >
            {t.tournamentTab[tabKey]}
          </button>
        ))}
      </div>

      {/* Participants tab */}
      {tab === 'participants' && (
        <div className="space-y-4">
          {canEdit && tournament.status === 'pending' && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowAddPlayer(true)}
                className="flex items-center gap-2 text-amber-400 hover:text-amber-300 text-sm font-medium transition-colors"
              >
                <Plus className="w-4 h-4" /> {t.tournaments.addParticipant}
              </button>
            </div>
          )}

          {canEdit && showAddPlayer && (
            <div className="bg-gray-900 border border-amber-500/30 rounded-xl p-4 space-y-3">
              <h3 className="text-white font-semibold text-sm">{t.tournaments.addParticipant}</h3>
              {availablePlayers.length === 0 ? (
                <p className="text-gray-500 text-sm">{t.tournaments.allPlayersJoined}</p>
              ) : (
                <>
                  <select
                    value={selectedPlayerId}
                    onChange={e => { setSelectedPlayerId(e.target.value); if (e.target.value) loadPlayerDecks(e.target.value); }}
                    className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                  >
                    <option value="">{t.tournaments.selectDuelist}</option>
                    {availablePlayers.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>

                  {selectedPlayerId && (
                    <select
                      value={selectedDeckId}
                      onChange={e => setSelectedDeckId(e.target.value)}
                      className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                    >
                      <option value="">{t.tournaments.noDeckSelected}</option>
                      {playerDecks.map(d => (
                        <option key={d.id} value={d.id}>{d.name} {d.archetype ? `(${d.archetype})` : ''}</option>
                      ))}
                    </select>
                  )}

                  <div className="flex gap-2 justify-end">
                    <button onClick={() => { setShowAddPlayer(false); setSelectedPlayerId(''); }} className="text-gray-400 hover:text-white text-sm px-3 py-1.5 rounded-lg hover:bg-gray-800 transition-colors">{t.common.cancel}</button>
                    <button
                      onClick={addParticipant}
                      disabled={!selectedPlayerId}
                      className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-gray-950 font-semibold text-sm px-4 py-1.5 rounded-lg transition-colors"
                    >
                      {t.common.add}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {participants.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>{t.tournaments.noParticipants}</p>
            </div>
          ) : (
            <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
              {participants.map((p, i) => (
                <div key={p.id} className={`flex items-center gap-4 px-5 py-4 ${i > 0 ? 'border-t border-gray-800' : ''}`}>
                  <button
                    onClick={() => onNavigatePlayer(p.player_id)}
                    className="w-10 h-10 rounded-full bg-gray-700 overflow-hidden flex items-center justify-center flex-shrink-0 hover:ring-2 hover:ring-amber-500/50 transition-all"
                  >
                    {p.player.photo_url ? (
                      <img src={p.player.photo_url} alt={p.player.name} className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-5 h-5 text-gray-400" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <button onClick={() => onNavigatePlayer(p.player_id)} className="text-white font-medium hover:text-amber-400 transition-colors">
                      {p.player.name}
                    </button>
                    {p.deck && <p className="text-gray-500 text-xs">{p.deck.name}</p>}
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <div className="flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-amber-400 font-bold">{p.points_earned}</span>
                    </div>
                    <span className="text-green-400 text-xs">{p.wins}{t.common.winShort}</span>
                    <span className="text-red-400 text-xs hidden sm:block">{p.losses}{t.common.lossShort}</span>
                    <span className="text-gray-400 text-xs hidden sm:block">{p.ties}{t.common.tieShort}</span>
                  </div>
                  {canEdit && tournament.status === 'pending' && (
                    <button
                      onClick={() => removeParticipant(p.id)}
                      className="p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Matches tab */}
      {tab === 'matches' && (
        <div className="space-y-6">
          {Object.keys(roundGroups).length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Swords className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>{t.tournaments.noMatches}</p>
            </div>
          ) : Object.entries(roundGroups).sort(([a], [b]) => parseInt(b) - parseInt(a)).map(([round, roundMatches]) => (
            <div key={round}>
              <div className="flex items-center gap-3 mb-3">
                <h3 className="text-white font-semibold">{t.tournaments.roundTitle(round)}</h3>
                <div className="h-px flex-1 bg-gray-800" />
                <span className="text-gray-500 text-xs">
                  {t.tournaments.roundProgress(
                    roundMatches.filter(m => m.status === 'completed').length,
                    roundMatches.length,
                  )}
                </span>
              </div>
              <div className="space-y-3">
                {roundMatches.map(match => (
                  <MatchCard
                    key={match.id}
                    match={match}
                    format={tournament.format}
                    canEdit={canEdit}
                    isRecording={recordingMatch === match.id}
                    isCorrection={correctingMatchId === match.id}
                    duelResults={duelResults}
                    onStartRecord={() => startRecordMatch(match.id)}
                    onStartCorrect={() => startCorrectMatch(match)}
                    onCancelRecord={cancelRecord}
                    onSetDuelResult={(duelNum, result) => setDuelResults(prev => ({ ...prev, [duelNum]: result }))}
                    onSubmit={() => recordMatchResult(match)}
                    onNavigatePlayer={onNavigatePlayer}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bracket tab (eliminación directa) */}
      {tab === 'bracket' && (
        <BracketView
          tournamentId={tournament.id}
          format={tournament.format}
          canEdit={canEdit}
          participants={participants}
        />
      )}

      {/* Standings tab */}
      {tab === 'standings' && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          {participants.length === 0 ? (
            <div className="text-center py-12 text-gray-500">{t.tournaments.noParticipants}</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-800">
                  <th className="text-left text-gray-400 text-xs font-medium px-6 py-3 w-10">#</th>
                  <th className="text-left text-gray-400 text-xs font-medium px-4 py-3">{t.common.duelist}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3">{t.common.points}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">{t.common.winShort}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">{t.common.lossShort}</th>
                  <th className="text-right text-gray-400 text-xs font-medium px-4 py-3 hidden sm:table-cell">{t.common.tieShort}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {[...participants]
                  .sort((a, b) => {
                    if (b.points_earned !== a.points_earned) return b.points_earned - a.points_earned;
                    if (a.losses !== b.losses) return a.losses - b.losses;
                    return b.wins - a.wins;
                  })
                  .map((p, i) => (
                    <tr key={p.id} className="hover:bg-gray-800/40 cursor-pointer transition-colors" onClick={() => onNavigatePlayer(p.player_id)}>
                      <td className="px-6 py-4 text-gray-500 text-sm font-medium">{i + 1}</td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gray-700 overflow-hidden flex items-center justify-center flex-shrink-0">
                            {p.player.photo_url ? (
                              <img src={p.player.photo_url} alt={p.player.name} className="w-full h-full object-cover" />
                            ) : (
                              <Users className="w-4 h-4 text-gray-400" />
                            )}
                          </div>
                          <span className="text-white font-medium">{p.player.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Star className="w-3.5 h-3.5 text-amber-400" />
                          <span className="text-amber-400 font-bold">{p.points_earned}</span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right text-green-400 font-medium hidden sm:table-cell">{p.wins}</td>
                      <td className="px-4 py-4 text-right text-red-400 font-medium hidden sm:table-cell">{p.losses}</td>
                      <td className="px-4 py-4 text-right text-gray-400 font-medium hidden sm:table-cell">{p.ties}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

interface MatchCardProps {
  match: MatchWithPlayers;
  format: string;
  canEdit: boolean;
  isRecording: boolean;
  isCorrection: boolean;
  duelResults: Record<number, 'a' | 'b' | 'tie'>;
  onStartRecord: () => void;
  onStartCorrect: () => void;
  onCancelRecord: () => void;
  onSetDuelResult: (duelNum: number, result: 'a' | 'b' | 'tie') => void;
  onSubmit: () => void;
  onNavigatePlayer: (id: string) => void;
}

function MatchCard({
  match, format, canEdit, isRecording, isCorrection, duelResults,
  onStartRecord, onStartCorrect, onCancelRecord, onSetDuelResult, onSubmit, onNavigatePlayer,
}: MatchCardProps) {
  const maxDuels = format === 'best-of-3' ? 3 : 1;

  const winnerLabel = (side: string | null) => {
    if (!side) return null;
    if (side === 'tie') return <span className="text-gray-400 text-xs font-medium bg-gray-700 px-2 py-0.5 rounded-full">{t.common.tie}</span>;
    if (side === 'a') return <span className="text-green-400 text-xs font-medium bg-green-500/10 border border-green-500/20 px-2 py-0.5 rounded-full">{t.tournaments.sideAWins}</span>;
    return <span className="text-blue-400 text-xs font-medium bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded-full">{t.tournaments.sideBWins}</span>;
  };

  const canSubmit = format === 'best-of-3'
    ? Object.keys(duelResults).length >= 1
    : duelResults[1] !== undefined;

  return (
    <div className={`bg-gray-900 border rounded-xl overflow-hidden transition-colors ${
      match.status === 'completed' ? 'border-gray-700' : isRecording ? 'border-amber-500/50' : 'border-gray-800'
    }`}>
      <div className="p-4">
        <div className="flex items-center gap-3">
          {/* Team A */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigatePlayer(match.team_a_player1)}
                className={`text-sm font-semibold truncate hover:text-amber-400 transition-colors ${
                  match.winner_side === 'a' ? 'text-green-400' : match.winner_side === 'b' ? 'text-gray-500' : 'text-white'
                }`}
              >
                {match.player_a1.name}
              </button>
            </div>
            {match.player_a2 && (
              <button onClick={() => onNavigatePlayer(match.team_a_player2!)} className="text-xs text-gray-400 hover:text-amber-400 transition-colors mt-0.5 block">
                + {match.player_a2.name}
              </button>
            )}
          </div>

          {/* VS / Result */}
          <div className="flex flex-col items-center gap-1 flex-shrink-0">
            {match.status === 'completed' ? (
              winnerLabel(match.winner_side)
            ) : (
              <span className="text-gray-500 text-sm font-bold">{t.common.vs}</span>
            )}
          </div>

          {/* Team B */}
          <div className="flex-1 min-w-0 text-right">
            <button
              onClick={() => onNavigatePlayer(match.team_b_player1)}
              className={`text-sm font-semibold truncate hover:text-amber-400 transition-colors ${
                match.winner_side === 'b' ? 'text-green-400' : match.winner_side === 'a' ? 'text-gray-500' : 'text-white'
              }`}
            >
              {match.player_b1.name}
            </button>
            {match.player_b2 && (
              <button onClick={() => onNavigatePlayer(match.team_b_player2!)} className="text-xs text-gray-400 hover:text-amber-400 transition-colors mt-0.5 block ml-auto">
                + {match.player_b2.name}
              </button>
            )}
          </div>

          {/* Action */}
          {canEdit && (
            <div className="flex-shrink-0 ml-2">
              {match.status === 'completed' ? (
                <button
                  onClick={onStartCorrect}
                  className="flex items-center gap-1.5 text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                >
                  <Pencil className="w-3 h-3" /> {t.tournaments.correctResult}
                </button>
              ) : isRecording ? (
                <button onClick={onCancelRecord} className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors">
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={onStartRecord}
                  className="flex items-center gap-1.5 text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                >
                  <Play className="w-3 h-3" /> {t.tournaments.recordMatch}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Duel result display for completed best-of-3 */}
        {match.status === 'completed' && match.duels.length > 0 && (
          <div className="mt-3 flex gap-2 justify-center">
            {match.duels.map(d => (
              <div key={d.id} className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                d.winner_side === 'a' ? 'bg-green-500/10 text-green-400' :
                d.winner_side === 'b' ? 'bg-blue-500/10 text-blue-400' :
                'bg-gray-700 text-gray-400'
              }`}>
                D{d.duel_number}: {d.winner_side === 'a' ? 'A' : d.winner_side === 'b' ? 'B' : '='}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recording panel */}
      {canEdit && isRecording && (
        <div className="border-t border-gray-800 bg-gray-800/50 p-4 space-y-3">
          <p className="text-gray-400 text-xs font-medium uppercase tracking-wider">
            {isCorrection
              ? t.tournaments.correctingResult
              : format === 'best-of-3'
                ? t.tournaments.recordDuelsHint
                : t.tournaments.selectMatchResult}
          </p>
          {isCorrection && (
            <p className="text-amber-400/90 text-xs">{t.tournaments.correctingHint}</p>
          )}
          {Array.from({ length: maxDuels }, (_, i) => i + 1).map(duelNum => (
            <div key={duelNum} className="flex items-center gap-2">
              {format === 'best-of-3' && (
                <span className="text-gray-500 text-xs w-12">{t.tournaments.duel(duelNum)}</span>
              )}
              <div className="flex gap-2 flex-1">
                {([
                  { side: 'a' as const, label: match.player_a1.name, color: 'green' },
                  { side: 'tie' as const, label: t.common.tie, color: 'gray' },
                  { side: 'b' as const, label: match.player_b1.name, color: 'blue' },
                ] as const).map(({ side, label, color }) => (
                  <button
                    key={side}
                    onClick={() => onSetDuelResult(duelNum, side)}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all duration-150 truncate px-2 ${
                      duelResults[duelNum] === side
                        ? color === 'green' ? 'bg-green-500 text-white' :
                          color === 'blue' ? 'bg-blue-500 text-white' :
                          'bg-gray-500 text-white'
                        : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <button onClick={onCancelRecord} className="flex-1 py-2 text-sm text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors">
              {t.common.cancel}
            </button>
            <button
              onClick={onSubmit}
              disabled={!canSubmit}
              className="flex-1 flex items-center justify-center gap-2 py-2 text-sm bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-gray-950 font-semibold rounded-lg transition-colors"
            >
              <Check className="w-4 h-4" /> {t.common.confirm}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export { MatchCard };
