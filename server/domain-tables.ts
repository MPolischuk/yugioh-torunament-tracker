export type ColumnKind = 'text' | 'integer' | 'boolean' | 'timestamp' | 'date' | 'json';

export type DomainColumn = {
  name: string;
  kind: ColumnKind;
};

export type DomainTable = {
  name: string;
  columns: readonly DomainColumn[];
};

function columns(spec: string): readonly DomainColumn[] {
  return spec.split(',').map((part) => {
    const [name, kind] = part.trim().split(':');
    if (!name || !kind) throw new Error(`Columna inválida: ${part}`);
    return { name, kind: kind as ColumnKind };
  });
}

// Orden de carga del documento 06. El borrado previo recorre esta lista al revés.
export const DOMAIN_TABLES: readonly DomainTable[] = [
  {
    name: 'players',
    columns: columns(
      'id:text,name:text,photo_url:text,total_points:integer,local_points:integer,league_points:integer,created_at:timestamp',
    ),
  },
  {
    name: 'decks',
    columns: columns('id:text,player_id:text,name:text,archetype:text,card_list:json,created_at:timestamp'),
  },
  {
    name: 'tournaments',
    columns: columns(
      'id:text,name:text,format:text,tournament_type:text,competition_mode:text,status:text,current_round:integer,event_date:date,created_at:timestamp',
    ),
  },
  {
    name: 'tournament_participants',
    columns: columns(
      'id:text,tournament_id:text,player_id:text,deck_id:text,points_earned:integer,wins:integer,losses:integer,ties:integer',
    ),
  },
  {
    name: 'matches',
    columns: columns(
      'id:text,tournament_id:text,round:integer,team_a_player1:text,team_a_player2:text,team_b_player1:text,team_b_player2:text,winner_side:text,winner_games:integer,loser_games:integer,status:text,created_at:timestamp',
    ),
  },
  {
    name: 'match_duels',
    columns: columns('id:text,match_id:text,duel_number:integer,winner_side:text,created_at:timestamp'),
  },
  {
    name: 'leagues',
    columns: columns('id:text,name:text,description:text,status:text,created_at:timestamp'),
  },
  {
    name: 'seasons',
    columns: columns(
      'id:text,league_id:text,season_number:integer,name:text,match_format:text,status:text,started_at:date,ended_at:date,created_at:timestamp',
    ),
  },
  {
    name: 'season_participants',
    columns: columns('season_id:text,player_id:text,points:integer,wins:integer,losses:integer,joined_at:timestamp'),
  },
  {
    name: 'league_duels',
    columns: columns(
      'id:text,season_id:text,player_a_id:text,player_b_id:text,winner_id:text,winner_games:integer,loser_games:integer,status:text,played_at:date,created_at:timestamp',
    ),
  },
  {
    name: 'league_duel_games',
    columns: columns('id:text,duel_id:text,game_number:integer,winner_id:text,created_at:timestamp'),
  },
  {
    name: 'day_sessions',
    columns: columns('id:text,season_id:text,session_date:date,notes:text,created_at:timestamp'),
  },
  {
    name: 'day_session_players',
    columns: columns('session_id:text,player_id:text'),
  },
  {
    name: 'point_transactions',
    columns: columns(
      'id:text,player_id:text,tournament_id:text,match_id:text,season_id:text,points:integer,reason:text,source_type:text,created_at:timestamp',
    ),
  },
  {
    name: 'bracket_matches',
    columns: columns(
      'id:text,tournament_id:text,round:integer,position:integer,player_a_id:text,player_b_id:text,winner_id:text,is_bye:boolean,status:text',
    ),
  },
];
