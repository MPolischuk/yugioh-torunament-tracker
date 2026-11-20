-- Esquema de dominio portado desde supabase/migrations, más la tabla admins.
-- uuid, timestamptz y date quedan en text. jsonb queda en text. boolean queda en integer 0/1.
-- La API escribe los id y las fechas. El motor no usa gen_random_uuid(), now() ni CURRENT_DATE.
-- No se portan RLS, policies, is_admin() ni profiles.

CREATE TABLE IF NOT EXISTS players (
  id text PRIMARY KEY,
  name text NOT NULL,
  photo_url text DEFAULT '',
  total_points integer NOT NULL DEFAULT 0,
  local_points integer NOT NULL DEFAULT 0,
  league_points integer NOT NULL DEFAULT 0,
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS decks (
  id text PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  name text NOT NULL,
  archetype text NOT NULL DEFAULT '',
  card_list text NOT NULL DEFAULT '[]',
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS tournaments (
  id text PRIMARY KEY,
  name text NOT NULL,
  format text NOT NULL DEFAULT '1v1' CHECK (format IN ('1v1', 'best-of-3', '2v2')),
  tournament_type text NOT NULL DEFAULT 'local' CHECK (tournament_type IN ('local')),
  competition_mode text NOT NULL DEFAULT 'rounds' CHECK (competition_mode IN ('rounds', 'elimination')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed')),
  current_round integer NOT NULL DEFAULT 0,
  event_date text NOT NULL,
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS tournament_participants (
  id text PRIMARY KEY,
  tournament_id text NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  deck_id text REFERENCES decks(id) ON DELETE SET NULL,
  points_earned integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  ties integer NOT NULL DEFAULT 0,
  UNIQUE (tournament_id, player_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id text PRIMARY KEY,
  tournament_id text NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round integer NOT NULL,
  team_a_player1 text NOT NULL REFERENCES players(id),
  team_a_player2 text REFERENCES players(id),
  team_b_player1 text NOT NULL REFERENCES players(id),
  team_b_player2 text REFERENCES players(id),
  winner_side text CHECK (winner_side IN ('a', 'b', 'tie', NULL)),
  winner_games integer CHECK (winner_games IN (0, 1, 2)),
  loser_games integer CHECK (loser_games IN (0, 1, 2)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS match_duels (
  id text PRIMARY KEY,
  match_id text NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  duel_number integer NOT NULL,
  winner_side text CHECK (winner_side IN ('a', 'b', 'tie')),
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS leagues (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS seasons (
  id text PRIMARY KEY,
  league_id text NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  season_number integer NOT NULL,
  name text,
  match_format text NOT NULL DEFAULT 'best-of-1' CHECK (match_format IN ('best-of-1', 'best-of-3')),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  started_at text NOT NULL,
  ended_at text,
  created_at text NOT NULL,
  UNIQUE (league_id, season_number)
);

CREATE TABLE IF NOT EXISTS season_participants (
  season_id text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  points integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  joined_at text NOT NULL,
  PRIMARY KEY (season_id, player_id)
);

CREATE TABLE IF NOT EXISTS league_duels (
  id text PRIMARY KEY,
  season_id text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  player_a_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  player_b_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  winner_id text REFERENCES players(id) ON DELETE SET NULL,
  winner_games integer CHECK (winner_games IN (0, 1, 2)),
  loser_games integer CHECK (loser_games IN (0, 1, 2)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  played_at text,
  created_at text NOT NULL,
  CHECK (player_a_id <> player_b_id)
);

CREATE TABLE IF NOT EXISTS league_duel_games (
  id text PRIMARY KEY,
  duel_id text NOT NULL REFERENCES league_duels(id) ON DELETE CASCADE,
  game_number integer NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  winner_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at text NOT NULL,
  UNIQUE (duel_id, game_number)
);

CREATE TABLE IF NOT EXISTS day_sessions (
  id text PRIMARY KEY,
  season_id text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  session_date text NOT NULL,
  notes text,
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS day_session_players (
  session_id text NOT NULL REFERENCES day_sessions(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY (session_id, player_id)
);

CREATE TABLE IF NOT EXISTS point_transactions (
  id text PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  tournament_id text REFERENCES tournaments(id) ON DELETE SET NULL,
  match_id text REFERENCES matches(id) ON DELETE SET NULL,
  season_id text REFERENCES seasons(id) ON DELETE SET NULL,
  points integer NOT NULL,
  reason text NOT NULL DEFAULT '',
  source_type text NOT NULL DEFAULT 'local_tournament' CHECK (source_type IN ('local_tournament', 'league', 'manual', 'migrated')),
  created_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS bracket_matches (
  id text PRIMARY KEY,
  tournament_id text NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round integer NOT NULL,
  position integer NOT NULL,
  player_a_id text REFERENCES players(id),
  player_b_id text REFERENCES players(id),
  winner_id text REFERENCES players(id),
  is_bye integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  UNIQUE (tournament_id, round, position)
);

CREATE TABLE IF NOT EXISTS admins (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at text NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_decks_player_id ON decks(player_id);
CREATE INDEX IF NOT EXISTS idx_tournament_participants_tournament_id ON tournament_participants(tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournament_participants_player_id ON tournament_participants(player_id);
CREATE INDEX IF NOT EXISTS idx_matches_tournament_id ON matches(tournament_id);
CREATE INDEX IF NOT EXISTS idx_matches_round ON matches(tournament_id, round);
CREATE INDEX IF NOT EXISTS idx_match_duels_match_id ON match_duels(match_id);
CREATE INDEX IF NOT EXISTS idx_point_transactions_player_id ON point_transactions(player_id);
CREATE INDEX IF NOT EXISTS idx_point_transactions_source_type ON point_transactions(source_type);
CREATE INDEX IF NOT EXISTS idx_point_transactions_tournament_id ON point_transactions(tournament_id);
CREATE INDEX IF NOT EXISTS idx_point_transactions_match_id ON point_transactions(match_id);
CREATE INDEX IF NOT EXISTS idx_seasons_league_id ON seasons(league_id);
CREATE INDEX IF NOT EXISTS idx_season_participants_season_id ON season_participants(season_id);
CREATE INDEX IF NOT EXISTS idx_league_duels_season_id ON league_duels(season_id);
CREATE INDEX IF NOT EXISTS idx_league_duels_players ON league_duels(player_a_id, player_b_id);
CREATE INDEX IF NOT EXISTS idx_day_sessions_season_id ON day_sessions(season_id);
CREATE INDEX IF NOT EXISTS idx_bracket_matches_tournament_id ON bracket_matches(tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournaments_event_date ON tournaments(event_date DESC);
