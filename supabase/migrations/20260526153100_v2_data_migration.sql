/*
  # v2 data migration

  Converts legacy local-tournament scoring (3 points per win) into unified scoring:
  - BO1 always awards 1 point to the winner, 0 otherwise.

  Notes:
  - We keep old point_transactions by marking them as `migrated` for traceability.
  - We then recompute cached totals from the new transactions.
*/

-- Ensure all existing tournaments are treated as local rounds
UPDATE public.tournaments
SET tournament_type = 'local',
    competition_mode = 'rounds'
WHERE tournament_type IS NULL
   OR tournament_type NOT IN ('local');

-- Mark existing point transactions as migrated (traceability)
UPDATE public.point_transactions
SET source_type = 'migrated'
WHERE source_type IS NULL
   OR source_type = 'local_tournament';

-- Reset cached totals
UPDATE public.players
SET total_points = 0,
    local_points = 0,
    league_points = 0;

-- Recreate local tournament points based on recorded wins in tournament_participants.
-- Legacy data is assumed to be BO1 tournaments.
INSERT INTO public.point_transactions (player_id, tournament_id, match_id, points, reason, source_type)
SELECT
  tp.player_id,
  tp.tournament_id,
  NULL,
  (tp.wins * 1),
  'Migración v2 — recálculo local BO1 (1 punto por victoria)',
  'local_tournament'
FROM public.tournament_participants tp
WHERE tp.wins > 0;

-- Recompute player totals from point transactions (excluding migrated)
UPDATE public.players p
SET local_points = (
      SELECT COALESCE(SUM(pt.points), 0)
      FROM public.point_transactions pt
      WHERE pt.player_id = p.id
        AND pt.source_type = 'local_tournament'
    ),
    league_points = (
      SELECT COALESCE(SUM(pt.points), 0)
      FROM public.point_transactions pt
      WHERE pt.player_id = p.id
        AND pt.source_type = 'league'
    ),
    total_points = (
      SELECT COALESCE(SUM(pt.points), 0)
      FROM public.point_transactions pt
      WHERE pt.player_id = p.id
        AND pt.source_type <> 'migrated'
    );

