/*
  # v2 bracket matches (elimination mode)
*/

CREATE TABLE IF NOT EXISTS public.bracket_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round integer NOT NULL,
  position integer NOT NULL,
  player_a_id uuid REFERENCES public.players(id),
  player_b_id uuid REFERENCES public.players(id),
  winner_id uuid REFERENCES public.players(id),
  is_bye boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  UNIQUE (tournament_id, round, position)
);

ALTER TABLE public.bracket_matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all select on bracket_matches"
  ON public.bracket_matches FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert bracket_matches"
  ON public.bracket_matches FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY "Admins update bracket_matches"
  ON public.bracket_matches FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete bracket_matches"
  ON public.bracket_matches FOR DELETE TO authenticated USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_bracket_matches_tournament_id ON public.bracket_matches(tournament_id);

