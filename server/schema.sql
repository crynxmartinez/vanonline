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
-- Opt-in competitive records. No cascade from the disposable game tables.
CREATE TABLE IF NOT EXISTS vo_accounts (
  account text PRIMARY KEY,
  recovery_hash text UNIQUE NOT NULL,
  alias text UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS vo_sessions (
  guest_hash text PRIMARY KEY,
  account text REFERENCES vo_accounts(account) NOT NULL
);
CREATE TABLE IF NOT EXISTS vo_results (
  game uuid PRIMARY KEY,
  mode text NOT NULL CHECK (mode IN ('casual','ranked')),
  rules text NOT NULL,
  season text,
  winner text NOT NULL,
  loser text NOT NULL CHECK (winner <> loser),
  reason text NOT NULL,
  winning_nation text NOT NULL,
  revision integer NOT NULL,
  finished_at timestamptz NOT NULL,
  evidence jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS vo_wins ON vo_results(winner);
CREATE INDEX IF NOT EXISTS vo_losses ON vo_results(loser);
CREATE TABLE IF NOT EXISTS vo_voided (
  game uuid PRIMARY KEY,
  voided_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL CHECK(reason='server-fault')
);
CREATE TABLE IF NOT EXISTS vo_ratings (
  account text REFERENCES vo_accounts(account) NOT NULL,
  season text NOT NULL,
  rating integer NOT NULL,
  played integer NOT NULL,
  PRIMARY KEY (account,season)
);
CREATE INDEX IF NOT EXISTS vo_ladder ON vo_ratings(season,rating DESC);
CREATE TABLE IF NOT EXISTS vo_changes (
  game uuid REFERENCES vo_results(game) NOT NULL,
  account text REFERENCES vo_accounts(account) NOT NULL,
  season text NOT NULL,
  before_rating integer NOT NULL,
  delta integer NOT NULL,
  after_rating integer NOT NULL CHECK (after_rating=before_rating+delta),
  PRIMARY KEY (game,account)
);
CREATE TABLE IF NOT EXISTS vo_daily (
  account text REFERENCES vo_accounts(account) NOT NULL,
  day text NOT NULL,
  matches integer NOT NULL,
  calls integer NOT NULL,
  blocks integer NOT NULL,
  PRIMARY KEY (account, day)
);
CREATE TABLE IF NOT EXISTS vo_grants (
  account text REFERENCES vo_accounts(account) NOT NULL,
  period text NOT NULL,
  goal text NOT NULL,
  game uuid REFERENCES vo_results(game) NOT NULL,
  xp integer NOT NULL,
  PRIMARY KEY (account,period,goal)
);
COMMIT;
