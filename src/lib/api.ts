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

  constructor(status: number) {
    super(`La API respondió ${status}`);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Las escrituras de la UI quedan apagadas hasta la fase 4. El login sigue marcando al admin. */
export const writesEnabled = false;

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

async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(path, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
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
