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
ALTER TABLE vo_games ADD COLUMN IF NOT EXISTS event_cursor integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS vo_decisions (
  game uuid NOT NULL REFERENCES vo_games(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  fingerprint text NOT NULL,
  PRIMARY KEY(game, request_id)
);
CREATE INDEX IF NOT EXISTS vo_cleanup ON vo_games(updated);
-- Reports outlive the matchmaking queue and its one-day game cleanup.
CREATE TABLE IF NOT EXISTS vo_reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reporter_hash text NOT NULL,
  request_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('bug','feature','combo','ruling','online','other')),
  details text NOT NULL CHECK (char_length(btrim(details)) BETWEEN 1 AND 2000),
  source text NOT NULL CHECK (source IN ('menu','match')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_hash, request_id)
);
CREATE INDEX IF NOT EXISTS vo_reports_recent ON vo_reports(reporter_hash, created_at DESC);
COMMIT;
