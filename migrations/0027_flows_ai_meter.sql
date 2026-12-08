CREATE TABLE IF NOT EXISTS flows_ai_meter (
  day TEXT NOT NULL,
  model TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0 CHECK (calls >= 0),
  exact INTEGER NOT NULL DEFAULT 0 CHECK (exact >= 0),
  guessed INTEGER NOT NULL DEFAULT 0 CHECK (guessed >= 0),
  tokens_in INTEGER NOT NULL DEFAULT 0 CHECK (tokens_in >= 0),
  tokens_cached INTEGER NOT NULL DEFAULT 0 CHECK (tokens_cached >= 0),
  tokens_out INTEGER NOT NULL DEFAULT 0 CHECK (tokens_out >= 0),
  milli INTEGER NOT NULL DEFAULT 0 CHECK (milli >= 0),
  PRIMARY KEY (day, model)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS flows_ai_hold (
  day TEXT NOT NULL,
  at INTEGER NOT NULL CHECK (at > 0),
  id TEXT NOT NULL,
  model TEXT NOT NULL,
  milli INTEGER NOT NULL CHECK (milli >= 0),
  PRIMARY KEY (day, at, id)
) WITHOUT ROWID;
