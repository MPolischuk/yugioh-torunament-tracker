/*
  # Admin auth and restrictive RLS

  - Public (anon): read-only on all tournament data
  - Authenticated admins (profiles.role = 'admin'): full CRUD

  ## Bootstrap first admin (run in Supabase SQL Editor after creating a user in Auth):
  INSERT INTO public.profiles (id, role)
  VALUES ('<uuid-from-auth.users>', 'admin');
*/

-- Admin profiles linked to Supabase Auth users
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Replace open write policies with admin-only writes (keep public read)

-- players
DROP POLICY IF EXISTS "Allow all insert on players" ON players;
DROP POLICY IF EXISTS "Allow all update on players" ON players;
DROP POLICY IF EXISTS "Allow all delete on players" ON players;

CREATE POLICY "Admins insert players"
  ON players FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update players"
  ON players FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete players"
  ON players FOR DELETE TO authenticated
  USING (public.is_admin());

-- decks
DROP POLICY IF EXISTS "Allow all insert on decks" ON decks;
DROP POLICY IF EXISTS "Allow all update on decks" ON decks;
DROP POLICY IF EXISTS "Allow all delete on decks" ON decks;

CREATE POLICY "Admins insert decks"
  ON decks FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update decks"
  ON decks FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete decks"
  ON decks FOR DELETE TO authenticated
  USING (public.is_admin());

-- tournaments
DROP POLICY IF EXISTS "Allow all insert on tournaments" ON tournaments;
DROP POLICY IF EXISTS "Allow all update on tournaments" ON tournaments;
DROP POLICY IF EXISTS "Allow all delete on tournaments" ON tournaments;

CREATE POLICY "Admins insert tournaments"
  ON tournaments FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update tournaments"
  ON tournaments FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete tournaments"
  ON tournaments FOR DELETE TO authenticated
  USING (public.is_admin());

-- tournament_participants
DROP POLICY IF EXISTS "Allow all insert on tournament_participants" ON tournament_participants;
DROP POLICY IF EXISTS "Allow all update on tournament_participants" ON tournament_participants;
DROP POLICY IF EXISTS "Allow all delete on tournament_participants" ON tournament_participants;

CREATE POLICY "Admins insert tournament_participants"
  ON tournament_participants FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update tournament_participants"
  ON tournament_participants FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete tournament_participants"
  ON tournament_participants FOR DELETE TO authenticated
  USING (public.is_admin());

-- matches
DROP POLICY IF EXISTS "Allow all insert on matches" ON matches;
DROP POLICY IF EXISTS "Allow all update on matches" ON matches;
DROP POLICY IF EXISTS "Allow all delete on matches" ON matches;

CREATE POLICY "Admins insert matches"
  ON matches FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update matches"
  ON matches FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete matches"
  ON matches FOR DELETE TO authenticated
  USING (public.is_admin());

-- match_duels
DROP POLICY IF EXISTS "Allow all insert on match_duels" ON match_duels;
DROP POLICY IF EXISTS "Allow all update on match_duels" ON match_duels;
DROP POLICY IF EXISTS "Allow all delete on match_duels" ON match_duels;

CREATE POLICY "Admins insert match_duels"
  ON match_duels FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update match_duels"
  ON match_duels FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete match_duels"
  ON match_duels FOR DELETE TO authenticated
  USING (public.is_admin());

-- point_transactions
DROP POLICY IF EXISTS "Allow all insert on point_transactions" ON point_transactions;
DROP POLICY IF EXISTS "Allow all update on point_transactions" ON point_transactions;
DROP POLICY IF EXISTS "Allow all delete on point_transactions" ON point_transactions;

CREATE POLICY "Admins insert point_transactions"
  ON point_transactions FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update point_transactions"
  ON point_transactions FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete point_transactions"
  ON point_transactions FOR DELETE TO authenticated
  USING (public.is_admin());
