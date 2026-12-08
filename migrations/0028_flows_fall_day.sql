CREATE TABLE IF NOT EXISTS flows_fall_day (
  session TEXT PRIMARY KEY,
  written_at INTEGER NOT NULL CHECK (written_at > 0),
  n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0),
  payload TEXT NOT NULL CHECK (length(payload) <= 262144)
) WITHOUT ROWID;
