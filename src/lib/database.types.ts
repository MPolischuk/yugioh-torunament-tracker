export interface Profile {
  id: string;
  role: 'admin';
  created_at: string;
}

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
      };
    Views: {};
    Functions: {};
  };
}

export interface Player {
    id: string;
    name: string;
    photo_url: string;
    total_points: number;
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
    match_id: string | null;
    points: number;
    reason: string;
    created_at: string;
  }
  
export type TournamentFormat = '1v1' | 'best-of-3' | '2v2';
export type MatchStatus = 'pending' | 'in_progress' | 'completed';
export type WinnerSide = 'a' | 'b' | 'tie';
