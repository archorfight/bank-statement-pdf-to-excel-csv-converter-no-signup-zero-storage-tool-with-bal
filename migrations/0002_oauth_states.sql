-- Per-attempt OAuth state storage. Each Google sign-in start writes its own
-- row, bound to a hash of the starting browser (user agent + IP), dead after
-- 600 s and consumed atomically by the first callback that presents it — so
-- two parallel starts never overwrite each other and a replayed state cannot
-- be exchanged twice.
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  browser_hash TEXT NOT NULL,
  return_to TEXT NOT NULL DEFAULT '/',
  created_at TEXT NOT NULL,
  consumed_at TEXT
);
CREATE INDEX IF NOT EXISTS oauth_states_created_idx ON oauth_states (created_at);
