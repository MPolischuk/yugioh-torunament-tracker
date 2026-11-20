import type {
  BracketMatch,
  CardEntry,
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
} from '../src/lib/database.types.ts';

export type PlayerRow = {
  id: string;
  name: string;
  photo_url: string | null;
  total_points: number;
  local_points: number;
  league_points: number;
  created_at: string;
};

export type DeckRow = {
  id: string;
  player_id: string;
  name: string;
  archetype: string;
  card_list: string;
  created_at: string;
};

export type TournamentRow = {
  id: string;
  name: string;
  format: Tournament['format'];
  tournament_type: Tournament['tournament_type'];
  competition_mode: Tournament['competition_mode'];
  status: Tournament['status'];
  current_round: number;
  event_date: string;
  created_at: string;
};

export type TournamentParticipantRow = {
  id: string;
  tournament_id: string;
  player_id: string;
  deck_id: string | null;
  points_earned: number;
  wins: number;
  losses: number;
  ties: number;
};

export type MatchRow = {
  id: string;
  tournament_id: string;
  round: number;
  team_a_player1: string;
  team_a_player2: string | null;
  team_b_player1: string;
  team_b_player2: string | null;
  winner_side: Match['winner_side'];
  winner_games: number | null;
  loser_games: number | null;
  status: Match['status'];
  created_at: string;
};

export type MatchDuelRow = {
  id: string;
  match_id: string;
  duel_number: number;
  winner_side: MatchDuel['winner_side'];
  created_at: string;
};

export type PointTransactionRow = {
  id: string;
  player_id: string;
  tournament_id: string | null;
  season_id: string | null;
  match_id: string | null;
  points: number;
  reason: string;
  source_type: PointTransaction['source_type'];
  created_at: string;
};

export type LeagueRow = {
  id: string;
  name: string;
  description: string | null;
  status: League['status'];
  created_at: string;
};

export type SeasonRow = {
  id: string;
  league_id: string;
  season_number: number;
  name: string | null;
  match_format: Season['match_format'];
  status: Season['status'];
  started_at: string;
  ended_at: string | null;
  created_at: string;
};

export type SeasonParticipantRow = {
  season_id: string;
  player_id: string;
  points: number;
  wins: number;
  losses: number;
  joined_at: string;
};

export type LeagueDuelRow = {
  id: string;
  season_id: string;
  player_a_id: string;
  player_b_id: string;
  winner_id: string | null;
  winner_games: number | null;
  loser_games: number | null;
  status: LeagueDuel['status'];
  played_at: string | null;
  created_at: string;
};

export type BracketRow = {
  id: string;
  tournament_id: string;
  round: number;
  position: number;
  player_a_id: string | null;
  player_b_id: string | null;
  winner_id: string | null;
  is_bye: number;
  status: BracketMatch['status'];
};

export function parseCardList(value: string): CardEntry[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const cards: CardEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const card = item as { name?: unknown; quantity?: unknown; type?: unknown };
      if (typeof card.name !== 'string') continue;
      if (typeof card.quantity !== 'number' || !Number.isFinite(card.quantity)) continue;
      if (card.type !== 'main' && card.type !== 'extra' && card.type !== 'side') continue;
      cards.push({ name: card.name, quantity: card.quantity, type: card.type });
    }
    return cards;
  } catch {
    return [];
  }
}

export function mapPlayer(row: PlayerRow): Player {
  return {
    id: row.id,
    name: row.name,
    photo_url: row.photo_url ?? '',
    total_points: row.total_points,
    local_points: row.local_points,
    league_points: row.league_points,
    created_at: row.created_at,
  };
}

export function mapDeck(row: DeckRow): Deck {
  return {
    id: row.id,
    player_id: row.player_id,
    name: row.name,
    archetype: row.archetype,
    card_list: parseCardList(row.card_list),
    created_at: row.created_at,
  };
}

export function mapTournament(row: TournamentRow): Tournament {
  return {
    id: row.id,
    name: row.name,
    format: row.format,
    tournament_type: row.tournament_type,
    competition_mode: row.competition_mode,
    status: row.status,
    current_round: row.current_round,
    event_date: row.event_date,
    created_at: row.created_at,
  };
}

export function mapParticipant(row: TournamentParticipantRow): TournamentParticipant {
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    player_id: row.player_id,
    deck_id: row.deck_id,
    points_earned: row.points_earned,
    wins: row.wins,
    losses: row.losses,
    ties: row.ties,
  };
}

export function mapMatch(row: MatchRow): Match {
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    round: row.round,
    team_a_player1: row.team_a_player1,
    team_a_player2: row.team_a_player2,
    team_b_player1: row.team_b_player1,
    team_b_player2: row.team_b_player2,
    winner_side: row.winner_side,
    winner_games: row.winner_games,
    loser_games: row.loser_games,
    status: row.status,
    created_at: row.created_at,
  };
}

export function mapMatchDuel(row: MatchDuelRow): MatchDuel {
  return {
    id: row.id,
    match_id: row.match_id,
    duel_number: row.duel_number,
    winner_side: row.winner_side,
    created_at: row.created_at,
  };
}

export function mapTransaction(row: PointTransactionRow): PointTransaction {
  return {
    id: row.id,
    player_id: row.player_id,
    tournament_id: row.tournament_id,
    season_id: row.season_id,
    match_id: row.match_id,
    points: row.points,
    reason: row.reason,
    source_type: row.source_type,
    created_at: row.created_at,
  };
}

export function mapLeague(row: LeagueRow): League {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    status: row.status,
    created_at: row.created_at,
  };
}

export function mapSeason(row: SeasonRow): Season {
  return {
    id: row.id,
    league_id: row.league_id,
    season_number: row.season_number,
    name: row.name,
    match_format: row.match_format,
    status: row.status,
    started_at: row.started_at,
    ended_at: row.ended_at,
    created_at: row.created_at,
  };
}

export function mapSeasonParticipant(row: SeasonParticipantRow): SeasonParticipant {
  return {
    season_id: row.season_id,
    player_id: row.player_id,
    points: row.points,
    wins: row.wins,
    losses: row.losses,
    joined_at: row.joined_at,
  };
}

export function mapLeagueDuel(row: LeagueDuelRow): LeagueDuel {
  return {
    id: row.id,
    season_id: row.season_id,
    player_a_id: row.player_a_id,
    player_b_id: row.player_b_id,
    winner_id: row.winner_id,
    winner_games: row.winner_games,
    loser_games: row.loser_games,
    status: row.status,
    played_at: row.played_at,
    created_at: row.created_at,
  };
}

export function mapBracket(row: BracketRow): BracketMatch {
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    round: row.round,
    position: row.position,
    player_a_id: row.player_a_id,
    player_b_id: row.player_b_id,
    winner_id: row.winner_id,
    is_bye: row.is_bye === 1,
    status: row.status,
  };
}
