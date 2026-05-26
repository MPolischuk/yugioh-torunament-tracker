/*
  # v2 schema additions (base)

  Adds minimal columns needed for:
  - Tournament types and competition modes (local rounds / elimination)
  - Unified scoring support for BO3 (winner/loser games on matches)
  - Point transaction source typing
  - Cached points by category on players
*/

-- tournaments: type + mode
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS tournament_type text NOT NULL DEFAULT 'local'
    CHECK (tournament_type IN ('local'));

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS competition_mode text NOT NULL DEFAULT 'rounds'
    CHECK (competition_mode IN ('rounds', 'elimination'));

-- matches: BO3 series score (winner/loser games)
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS winner_games int CHECK (winner_games IN (0, 1, 2)),
  ADD COLUMN IF NOT EXISTS loser_games  int CHECK (loser_games  IN (0, 1, 2));

-- point_transactions: source typing + season linkage (FK added in v2 league migration)
ALTER TABLE public.point_transactions
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'local_tournament'
    CHECK (source_type IN ('local_tournament', 'league', 'manual', 'migrated')),
  ADD COLUMN IF NOT EXISTS season_id uuid;

-- players: cached subtotals
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS local_points  integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS league_points integer NOT NULL DEFAULT 0;

-- helpful indexes
CREATE INDEX IF NOT EXISTS idx_point_transactions_source_type ON public.point_transactions(source_type);
CREATE INDEX IF NOT EXISTS idx_point_transactions_tournament_id ON public.point_transactions(tournament_id);
CREATE INDEX IF NOT EXISTS idx_point_transactions_match_id ON public.point_transactions(match_id);

