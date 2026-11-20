import type {
  BracketMatch,
  Deck,
  League,
  LeagueDuel,
  Match,
  MatchDuel,
  Player,
  PointTransaction,
  Season,
  SeasonParticipant,
  Tournament,
  TournamentParticipant,
} from './database.types';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, detail?: string) {
    super(detail?.trim() || `La API respondió ${status}`);
    this.name = 'ApiError';
    this.status = status;
  }
}

export type ParticipationWithTournament = TournamentParticipant & { tournament: Tournament };

export type PlayerDetail = {
  player: Player;
  decks: Deck[];
  participations: ParticipationWithTournament[];
  transactions: PointTransaction[];
};

export type ParticipantWithPlayer = TournamentParticipant & { player: Player; deck: Deck | null };

export type TournamentDetail = {
  tournament: Tournament;
  participants: ParticipantWithPlayer[];
  matches: Match[];
  duels: MatchDuel[];
  players: Player[];
  bracket: BracketMatch[];
};

export type LeagueDetail = {
  league: League;
  seasons: Season[];
};

export type SeasonParticipantWithPlayer = SeasonParticipant & { player: Player };

export type SeasonDetail = {
  season: Season;
  participants: SeasonParticipantWithPlayer[];
  duels: LeagueDuel[];
  players: Player[];
};

export type RankingsPayload = {
  players: Player[];
  tournament_participants: TournamentParticipant[];
  season_participants: SeasonParticipant[];
};

export type DashboardPayload = {
  top_players: Player[];
  recent_tournaments: Tournament[];
  counts: {
    players: number;
    tournaments: number;
    active_tournaments: number;
  };
  leaders: {
    global: Player | null;
    local: Player | null;
    league: Player | null;
  };
};

async function parse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
    const detail = payload && typeof payload.error === 'string' ? payload.error : undefined;
    throw new ApiError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(path, { credentials: 'include', cache: 'no-store' });
  return parse<T>(response);
}

async function apiSend<T>(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return parse<T>(response);
}

export function getPlayers(): Promise<Player[]> {
  return apiGet('/api/players');
}

export function getPlayer(id: string): Promise<PlayerDetail> {
  return apiGet(`/api/players/${encodeURIComponent(id)}`);
}

export function getTournaments(): Promise<Tournament[]> {
  return apiGet('/api/tournaments');
}

export function getTournament(id: string): Promise<TournamentDetail> {
  return apiGet(`/api/tournaments/${encodeURIComponent(id)}`);
}

export function getLeagues(): Promise<League[]> {
  return apiGet('/api/leagues');
}

export function getLeague(id: string): Promise<LeagueDetail> {
  return apiGet(`/api/leagues/${encodeURIComponent(id)}`);
}

export function getSeason(id: string): Promise<SeasonDetail> {
  return apiGet(`/api/seasons/${encodeURIComponent(id)}`);
}

export function getRankings(): Promise<RankingsPayload> {
  return apiGet('/api/rankings');
}

export function getDashboard(): Promise<DashboardPayload> {
  return apiGet('/api/dashboard');
}

export function createPlayer(input: { name: string; photo_url: string }): Promise<Player> {
  return apiSend('/api/players', 'POST', input);
}

export function updatePlayer(id: string, patch: { name?: string; photo_url?: string }): Promise<Player> {
  return apiSend(`/api/players/${encodeURIComponent(id)}`, 'PATCH', patch);
}

export function deletePlayer(id: string): Promise<{ ok: true }> {
  return apiSend(`/api/players/${encodeURIComponent(id)}`, 'DELETE');
}

export function createDeck(playerId: string, input: { name: string; archetype: string; card_list: Deck['card_list'] }): Promise<Deck> {
  return apiSend(`/api/players/${encodeURIComponent(playerId)}/decks`, 'POST', input);
}

export function updateDeckCards(playerId: string, deckId: string, cardList: Deck['card_list']): Promise<Deck> {
  return apiSend(`/api/players/${encodeURIComponent(playerId)}/decks/${encodeURIComponent(deckId)}`, 'PATCH', {
    card_list: cardList,
  });
}

export function deleteDeck(playerId: string, deckId: string): Promise<{ ok: true }> {
  return apiSend(`/api/players/${encodeURIComponent(playerId)}/decks/${encodeURIComponent(deckId)}`, 'DELETE');
}

export function adjustPlayerPoints(playerId: string, input: { points: number; reason?: string }): Promise<{ player: Player; transaction: PointTransaction }> {
  return apiSend(`/api/players/${encodeURIComponent(playerId)}/point-adjustments`, 'POST', input);
}

export function createTournament(input: {
  name: string;
  format: Tournament['format'];
  competition_mode: Tournament['competition_mode'];
  event_date: string;
}): Promise<Tournament> {
  return apiSend('/api/tournaments', 'POST', input);
}

export function updateTournament(id: string, patch: { status?: Tournament['status']; current_round?: number }): Promise<Tournament> {
  return apiSend(`/api/tournaments/${encodeURIComponent(id)}`, 'PATCH', patch);
}

export function deleteTournament(id: string): Promise<{ ok: true }> {
  return apiSend(`/api/tournaments/${encodeURIComponent(id)}`, 'DELETE');
}

export function finishTournament(id: string): Promise<Tournament> {
  return apiSend(`/api/tournaments/${encodeURIComponent(id)}/finish`, 'POST');
}

export function addTournamentParticipant(tournamentId: string, input: { player_id: string; deck_id: string | null }): Promise<TournamentParticipant> {
  return apiSend(`/api/tournaments/${encodeURIComponent(tournamentId)}/participants`, 'POST', input);
}

export function removeTournamentParticipant(tournamentId: string, participantId: string): Promise<{ ok: true }> {
  return apiSend(
    `/api/tournaments/${encodeURIComponent(tournamentId)}/participants/${encodeURIComponent(participantId)}`,
    'DELETE',
  );
}

export function openTournamentRound(
  tournamentId: string,
  pairings: Array<{ player_a_id: string; player_b_id: string | null }>,
): Promise<{ tournament: Tournament; matches: Match[] }> {
  return apiSend(`/api/tournaments/${encodeURIComponent(tournamentId)}/rounds`, 'POST', { pairings });
}

export function createBracket(
  tournamentId: string,
  matches: Array<{
    round: number;
    position: number;
    player_a_id: string | null;
    player_b_id: string | null;
    is_bye: boolean;
  }>,
): Promise<BracketMatch[]> {
  return apiSend(`/api/tournaments/${encodeURIComponent(tournamentId)}/bracket`, 'POST', { matches });
}

export function recordMatchResult(
  matchId: string,
  games: Array<{ duel_number: number; winner_side: 'a' | 'b' | 'tie' }>,
): Promise<{ match: Match; duels: MatchDuel[]; transactions: PointTransaction[] }> {
  return apiSend(`/api/matches/${encodeURIComponent(matchId)}/result`, 'POST', { games });
}

export function revertMatch(matchId: string): Promise<Match> {
  return apiSend(`/api/matches/${encodeURIComponent(matchId)}/revert`, 'POST');
}

export function recordBracketResult(matchId: string, winnerId: string): Promise<{ match: BracketMatch }> {
  return apiSend(`/api/bracket-matches/${encodeURIComponent(matchId)}/result`, 'POST', { winner_id: winnerId });
}

export function createLeague(input: { name: string; description: string | null }): Promise<League> {
  return apiSend('/api/leagues', 'POST', input);
}

export function createSeason(leagueId: string, input: {
  season_number: number;
  name: string | null;
  match_format: Season['match_format'];
  started_at: string;
}): Promise<Season> {
  return apiSend(`/api/leagues/${encodeURIComponent(leagueId)}/seasons`, 'POST', input);
}

export function addSeasonParticipant(seasonId: string, playerId: string): Promise<{ participant: SeasonParticipant; duels: LeagueDuel[] }> {
  return apiSend(`/api/seasons/${encodeURIComponent(seasonId)}/participants`, 'POST', { player_id: playerId });
}

export function recordLeagueDuel(duelId: string, input: {
  winner_id: string;
  winner_games: number;
  loser_games: number;
}): Promise<unknown> {
  return apiSend(`/api/league-duels/${encodeURIComponent(duelId)}/result`, 'POST', input);
}
