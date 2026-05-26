/*
  # v2 league tables

  Adds league mode:
  - leagues, seasons, season_participants
  - league_duels, league_duel_games
  - day_sessions, day_session_players

  RLS:
  - Public read (anon/authenticated)
  - Admin-only writes (authenticated + public.is_admin())
*/

-- leagues
CREATE TABLE IF NOT EXISTS public.leagues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.leagues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on leagues"
  ON public.leagues FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert leagues"
  ON public.leagues FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update leagues"
  ON public.leagues FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete leagues"
  ON public.leagues FOR DELETE TO authenticated USING (public.is_admin());

-- seasons
CREATE TABLE IF NOT EXISTS public.seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
  season_number int NOT NULL,
  name text,
  match_format text NOT NULL DEFAULT 'best-of-1' CHECK (match_format IN ('best-of-1', 'best-of-3')),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  started_at date NOT NULL DEFAULT CURRENT_DATE,
  ended_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (league_id, season_number)
);

ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on seasons"
  ON public.seasons FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert seasons"
  ON public.seasons FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update seasons"
  ON public.seasons FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete seasons"
  ON public.seasons FOR DELETE TO authenticated USING (public.is_admin());

-- season_participants
CREATE TABLE IF NOT EXISTS public.season_participants (
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  points integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season_id, player_id)
);

ALTER TABLE public.season_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on season_participants"
  ON public.season_participants FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert season_participants"
  ON public.season_participants FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update season_participants"
  ON public.season_participants FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete season_participants"
  ON public.season_participants FOR DELETE TO authenticated USING (public.is_admin());

-- league_duels
CREATE TABLE IF NOT EXISTS public.league_duels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  player_a_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  player_b_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  winner_id uuid REFERENCES public.players(id) ON DELETE SET NULL,
  winner_games int CHECK (winner_games IN (0, 1, 2)),
  loser_games int CHECK (loser_games IN (0, 1, 2)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  played_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (player_a_id <> player_b_id)
);

ALTER TABLE public.league_duels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on league_duels"
  ON public.league_duels FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert league_duels"
  ON public.league_duels FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update league_duels"
  ON public.league_duels FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete league_duels"
  ON public.league_duels FOR DELETE TO authenticated USING (public.is_admin());

-- league_duel_games
CREATE TABLE IF NOT EXISTS public.league_duel_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duel_id uuid NOT NULL REFERENCES public.league_duels(id) ON DELETE CASCADE,
  game_number int NOT NULL CHECK (game_number BETWEEN 1 AND 3),
  winner_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (duel_id, game_number)
);

ALTER TABLE public.league_duel_games ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on league_duel_games"
  ON public.league_duel_games FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert league_duel_games"
  ON public.league_duel_games FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update league_duel_games"
  ON public.league_duel_games FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete league_duel_games"
  ON public.league_duel_games FOR DELETE TO authenticated USING (public.is_admin());

-- day_sessions
CREATE TABLE IF NOT EXISTS public.day_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  session_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.day_session_players (
  session_id uuid NOT NULL REFERENCES public.day_sessions(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  PRIMARY KEY (session_id, player_id)
);

ALTER TABLE public.day_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.day_session_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on day_sessions"
  ON public.day_sessions FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert day_sessions"
  ON public.day_sessions FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update day_sessions"
  ON public.day_sessions FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete day_sessions"
  ON public.day_sessions FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "Allow all select on day_session_players"
  ON public.day_session_players FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert day_session_players"
  ON public.day_session_players FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update day_session_players"
  ON public.day_session_players FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete day_session_players"
  ON public.day_session_players FOR DELETE TO authenticated USING (public.is_admin());

-- link point_transactions.season_id to seasons
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'point_transactions_season_id_fkey'
  ) THEN
    ALTER TABLE public.point_transactions
      ADD CONSTRAINT point_transactions_season_id_fkey
      FOREIGN KEY (season_id) REFERENCES public.seasons(id) ON DELETE SET NULL;
  END IF;
END $$;

-- indexes
CREATE INDEX IF NOT EXISTS idx_seasons_league_id ON public.seasons(league_id);
CREATE INDEX IF NOT EXISTS idx_season_participants_season_id ON public.season_participants(season_id);
CREATE INDEX IF NOT EXISTS idx_league_duels_season_id ON public.league_duels(season_id);
CREATE INDEX IF NOT EXISTS idx_league_duels_players ON public.league_duels(player_a_id, player_b_id);
CREATE INDEX IF NOT EXISTS idx_day_sessions_season_id ON public.day_sessions(season_id);

