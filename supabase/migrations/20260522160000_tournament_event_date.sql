/*
  # Tournament event date

  Adds event_date to tournaments (the scheduled/actual day of the event).
*/

ALTER TABLE tournaments
  ADD COLUMN IF NOT EXISTS event_date date NOT NULL DEFAULT CURRENT_DATE;

CREATE INDEX IF NOT EXISTS idx_tournaments_event_date ON tournaments(event_date DESC);
