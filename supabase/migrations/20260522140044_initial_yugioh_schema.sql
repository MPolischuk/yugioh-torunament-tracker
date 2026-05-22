/*
  # Yu-Gi-Oh Tournament Tracker - Initial Schema

  ## Overview
  This migration creates all the tables needed for a local Yu-Gi-Oh tournament tracking app.

  ## New Tables

  ### players
  - Stores player profiles with photo URL, name, and total points.

  ### decks
  - Stores player decks. Each deck belongs to a player. Card list stored as JSONB array.

  ### tournaments
  - Stores tournament info, duel format (1v1, best-of-3, 2v2), and status (pending/active/completed).

  ### tournament_participants
  - Links players to tournaments and records which deck they use for that tournament.

  ### matches
  - Stores each match (pairing) in a tournament. Supports both 1v1 and 2v2 (team_a_player2, team_b_player2 nullable).
  - Records round number, winner side, and whether it was a tie.

  ### match_duels
  - For best-of-3 formats, stores individual duel results within a match.

  ### point_transactions
  - Audit log of all point changes per player.

  ## Security
  - RLS enabled on all tables with open policies for authenticated and anon access
    (local app without individual user auth).
*/

-- Players table
CREATE TABLE IF NOT EXISTS players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  photo_url text DEFAULT '',
  total_points integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE players ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on players"
  ON players FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Allow all insert on players"
  ON players FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow all update on players"
  ON players FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow all delete on players"
  ON players FOR DELETE
  TO anon, authenticated
  USING (true);

-- Decks table
CREATE TABLE IF NOT EXISTS decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  name text NOT NULL,
  archetype text NOT NULL DEFAULT '',
  card_list jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE decks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on decks"
  ON decks FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Allow all insert on decks"
  ON decks FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Allow all update on decks"
  ON decks FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow all delete on decks"
  ON decks FOR DELETE TO anon, authenticated USING (true);

-- Tournaments table
CREATE TABLE IF NOT EXISTS tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  format text NOT NULL DEFAULT '1v1' CHECK (format IN ('1v1', 'best-of-3', '2v2')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed')),
  current_round integer NOT NULL DEFAULT 0,
  event_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tournaments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on tournaments"
  ON tournaments FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Allow all insert on tournaments"
  ON tournaments FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Allow all update on tournaments"
  ON tournaments FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow all delete on tournaments"
  ON tournaments FOR DELETE TO anon, authenticated USING (true);

-- Tournament participants table
CREATE TABLE IF NOT EXISTS tournament_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  deck_id uuid REFERENCES decks(id) ON DELETE SET NULL,
  points_earned integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  ties integer NOT NULL DEFAULT 0,
  UNIQUE(tournament_id, player_id)
);

ALTER TABLE tournament_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on tournament_participants"
  ON tournament_participants FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Allow all insert on tournament_participants"
  ON tournament_participants FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Allow all update on tournament_participants"
  ON tournament_participants FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow all delete on tournament_participants"
  ON tournament_participants FOR DELETE TO anon, authenticated USING (true);

-- Matches table
CREATE TABLE IF NOT EXISTS matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round integer NOT NULL,
  team_a_player1 uuid NOT NULL REFERENCES players(id),
  team_a_player2 uuid REFERENCES players(id),
  team_b_player1 uuid NOT NULL REFERENCES players(id),
  team_b_player2 uuid REFERENCES players(id),
  winner_side text CHECK (winner_side IN ('a', 'b', 'tie', NULL)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on matches"
  ON matches FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Allow all insert on matches"
  ON matches FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Allow all update on matches"
  ON matches FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow all delete on matches"
  ON matches FOR DELETE TO anon, authenticated USING (true);

-- Match duels table (for best-of-3)
CREATE TABLE IF NOT EXISTS match_duels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  duel_number integer NOT NULL,
  winner_side text CHECK (winner_side IN ('a', 'b', 'tie')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE match_duels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on match_duels"
  ON match_duels FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Allow all insert on match_duels"
  ON match_duels FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Allow all update on match_duels"
  ON match_duels FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow all delete on match_duels"
  ON match_duels FOR DELETE TO anon, authenticated USING (true);

-- Point transactions audit log
CREATE TABLE IF NOT EXISTS point_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  tournament_id uuid REFERENCES tournaments(id) ON DELETE SET NULL,
  match_id uuid REFERENCES matches(id) ON DELETE SET NULL,
  points integer NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE point_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on point_transactions"
  ON point_transactions FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Allow all insert on point_transactions"
  ON point_transactions FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Allow all update on point_transactions"
  ON point_transactions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow all delete on point_transactions"
  ON point_transactions FOR DELETE TO anon, authenticated USING (true);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_decks_player_id ON decks(player_id);
CREATE INDEX IF NOT EXISTS idx_tournament_participants_tournament_id ON tournament_participants(tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournament_participants_player_id ON tournament_participants(player_id);
CREATE INDEX IF NOT EXISTS idx_matches_tournament_id ON matches(tournament_id);
CREATE INDEX IF NOT EXISTS idx_matches_round ON matches(tournament_id, round);
CREATE INDEX IF NOT EXISTS idx_match_duels_match_id ON match_duels(match_id);
CREATE INDEX IF NOT EXISTS idx_point_transactions_player_id ON point_transactions(player_id);
