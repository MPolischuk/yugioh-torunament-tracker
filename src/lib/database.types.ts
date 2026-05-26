export interface Profile {
  id: string;
  role: 'admin';
  created_at: string;
}

export type PointSourceType = 'local_tournament' | 'league' | 'manual' | 'migrated';

export interface Database {
  public: {
    Tables: {
        players: {
          Row: Player;
          Insert: Omit<Player, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<Player, 'id' | 'created_at'>>;
          Relationships: [];
        };
        decks: {
          Row: Deck;
          Insert: Omit<Deck, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<Deck, 'id' | 'created_at'>>;
          Relationships: [];
        };
        tournaments: {
          Row: Tournament;
          Insert: Omit<Tournament, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<Tournament, 'id' | 'created_at'>>;
          Relationships: [];
        };
        tournament_participants: {
          Row: TournamentParticipant;
          Insert: Omit<TournamentParticipant, 'id'> & { id?: string };
          Update: Partial<Omit<TournamentParticipant, 'id'>>;
          Relationships: [];
        };
        matches: {
          Row: Match;
          Insert: Omit<Match, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<Match, 'id' | 'created_at'>>;
          Relationships: [];
        };
        match_duels: {
          Row: MatchDuel;
          Insert: Omit<MatchDuel, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<MatchDuel, 'id' | 'created_at'>>;
          Relationships: [];
        };
        point_transactions: {
          Row: PointTransaction;
          Insert: Omit<PointTransaction, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<PointTransaction, 'id' | 'created_at'>>;
          Relationships: [];
        };
        profiles: {
          Row: Profile;
          Insert: { id: string; role?: 'admin'; created_at?: string };
          Update: Partial<Pick<Profile, 'role'>>;
          Relationships: [];
        };
        leagues: {
          Row: League;
          Insert: Omit<League, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<League, 'id' | 'created_at'>>;
          Relationships: [];
        };
        seasons: {
          Row: Season;
          Insert: Omit<Season, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<Season, 'id' | 'created_at'>>;
          Relationships: [];
        };
        season_participants: {
          Row: SeasonParticipant;
          Insert: Omit<SeasonParticipant, 'joined_at'> & { joined_at?: string };
          Update: Partial<Omit<SeasonParticipant, 'season_id' | 'player_id'>>;
          Relationships: [];
        };
        league_duels: {
          Row: LeagueDuel;
          Insert: Omit<LeagueDuel, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<LeagueDuel, 'id' | 'created_at'>>;
          Relationships: [];
        };
        league_duel_games: {
          Row: LeagueDuelGame;
          Insert: Omit<LeagueDuelGame, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<LeagueDuelGame, 'id' | 'created_at'>>;
          Relationships: [];
        };
        day_sessions: {
          Row: DaySession;
          Insert: Omit<DaySession, 'id' | 'created_at'> & { id?: string; created_at?: string };
          Update: Partial<Omit<DaySession, 'id' | 'created_at'>>;
          Relationships: [];
        };
        day_session_players: {
          Row: DaySessionPlayer;
          Insert: DaySessionPlayer;
          Update: Partial<DaySessionPlayer>;
          Relationships: [];
        };
        bracket_matches: {
          Row: BracketMatch;
          Insert: Omit<BracketMatch, 'id'> & { id?: string };
          Update: Partial<Omit<BracketMatch, 'id'>>;
          Relationships: [];
        };
      };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export interface Player {
    id: string;
    name: string;
    photo_url: string;
    total_points: number;
    local_points: number;
    league_points: number;
    created_at: string;
  }
  
export interface Deck {
    id: string;
    player_id: string;
    name: string;
    archetype: string;
    card_list: CardEntry[];
    created_at: string;
  }
  
export interface CardEntry {
    name: string;
    quantity: number;
    type: 'main' | 'extra' | 'side';
  }
  
export interface Tournament {
    id: string;
    name: string;
    format: '1v1' | 'best-of-3' | '2v2';
    tournament_type: 'local';
    competition_mode: 'rounds' | 'elimination';
    status: 'pending' | 'active' | 'completed';
    current_round: number;
    event_date: string;
    created_at: string;
  }
  
export interface TournamentParticipant {
    id: string;
    tournament_id: string;
    player_id: string;
    deck_id: string | null;
    points_earned: number;
    wins: number;
    losses: number;
    ties: number;
  }
  
export interface Match {
    id: string;
    tournament_id: string;
    round: number;
    team_a_player1: string;
    team_a_player2: string | null;
    team_b_player1: string;
    team_b_player2: string | null;
    winner_side: 'a' | 'b' | 'tie' | null;
    winner_games: number | null;
    loser_games: number | null;
    status: 'pending' | 'in_progress' | 'completed';
    created_at: string;
  }
  
export interface MatchDuel {
    id: string;
    match_id: string;
    duel_number: number;
    winner_side: 'a' | 'b' | 'tie' | null;
    created_at: string;
  }
  
export interface PointTransaction {
    id: string;
    player_id: string;
    tournament_id: string | null;
    season_id: string | null;
    match_id: string | null;
    points: number;
    reason: string;
    source_type: PointSourceType;
    created_at: string;
  }
  
export type TournamentFormat = '1v1' | 'best-of-3' | '2v2';
export type MatchStatus = 'pending' | 'in_progress' | 'completed';
export type WinnerSide = 'a' | 'b' | 'tie';

export interface League {
  id: string;
  name: string;
  description: string | null;
  status: 'active' | 'archived';
  created_at: string;
}

export interface Season {
  id: string;
  league_id: string;
  season_number: number;
  name: string | null;
  match_format: 'best-of-1' | 'best-of-3';
  status: 'in_progress' | 'completed';
  started_at: string;
  ended_at: string | null;
  created_at: string;
}

export interface SeasonParticipant {
  season_id: string;
  player_id: string;
  points: number;
  wins: number;
  losses: number;
  joined_at: string;
}

export interface LeagueDuel {
  id: string;
  season_id: string;
  player_a_id: string;
  player_b_id: string;
  winner_id: string | null;
  winner_games: number | null;
  loser_games: number | null;
  status: 'pending' | 'completed';
  played_at: string | null;
  created_at: string;
}

export interface LeagueDuelGame {
  id: string;
  duel_id: string;
  game_number: number;
  winner_id: string;
  created_at: string;
}

export interface DaySession {
  id: string;
  season_id: string;
  session_date: string;
  notes: string | null;
  created_at: string;
}

export interface DaySessionPlayer {
  session_id: string;
  player_id: string;
}

export interface BracketMatch {
  id: string;
  tournament_id: string;
  round: number;
  position: number;
  player_a_id: string | null;
  player_b_id: string | null;
  winner_id: string | null;
  is_bye: boolean;
  status: 'pending' | 'in_progress' | 'completed';
}
