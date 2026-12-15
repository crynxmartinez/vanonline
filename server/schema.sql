BEGIN;
CREATE TABLE IF NOT EXISTS vo_games (
  id uuid PRIMARY KEY,
  data text NOT NULL,
  updated timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS vo_players (
  player text PRIMARY KEY,
  game uuid REFERENCES vo_games(id),
  entry text,
  queued timestamptz,
  seen timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vo_queue ON vo_players(queued) WHERE game IS NULL AND queued IS NOT NULL;
ALTER TABLE vo_games ADD COLUMN IF NOT EXISTS revision integer;
ALTER TABLE vo_games ADD COLUMN IF NOT EXISTS wake_at bigint;
CREATE INDEX IF NOT EXISTS vo_cleanup ON vo_games(updated);
COMMIT;
