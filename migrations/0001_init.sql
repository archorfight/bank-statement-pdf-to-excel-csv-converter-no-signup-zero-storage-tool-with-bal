-- Bank Statement Converter — initial schema.
-- PDF bytes, parsed transactions and balance figures are never stored anywhere:
-- every table below holds at most identifiers, counts and status.

CREATE TABLE IF NOT EXISTS quota_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_hash TEXT NOT NULL,
  day TEXT NOT NULL,
  pages_used INTEGER NOT NULL DEFAULT 0,
  last_file_hash TEXT,
  UNIQUE(subject_hash, day)
);

CREATE TABLE IF NOT EXISTS entitlements (
  user_id TEXT PRIMARY KEY,
  plan TEXT,
  pages_remaining INTEGER,
  pack_pages INTEGER,
  renews_at TEXT,
  provider TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  provider_event_id TEXT UNIQUE,
  user_id TEXT,
  tier TEXT,
  status TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  page TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  sid TEXT,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_quota_day ON quota_usage (day);
CREATE INDEX IF NOT EXISTS idx_events_at ON shipsite_events (occurred_at);
