CREATE TABLE IF NOT EXISTS flows_fall_out (
  session TEXT NOT NULL,
  h INTEGER NOT NULL CHECK (h >= 0 AND h <= 5),
  at TEXT NOT NULL,
  written_at INTEGER NOT NULL CHECK (written_at > 0),
  n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0),
  stats TEXT NOT NULL CHECK (length(stats) <= 4096),
  payload TEXT NOT NULL CHECK (length(payload) <= 65536),
  PRIMARY KEY (session, h)
) WITHOUT ROWID;
