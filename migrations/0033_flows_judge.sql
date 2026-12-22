CREATE TABLE IF NOT EXISTS flows_headline (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 14 AND 120),
  at INTEGER NOT NULL CHECK (at > 0),
  day TEXT NOT NULL CHECK (length(day) = 10),
  source TEXT,
  text TEXT NOT NULL CHECK (length(text) <= 240),
  kind TEXT,
  level INTEGER CHECK (level IS NULL OR (level >= 0 AND level <= 3)),
  names TEXT NOT NULL DEFAULT '[]',
  unsure TEXT NOT NULL DEFAULT '[]',
  story TEXT NOT NULL,
  how TEXT NOT NULL CHECK (how IN ('model', 'rule', 'repeat')),
  model TEXT,
  v INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS flows_headline_name (
  t TEXT NOT NULL,
  at INTEGER NOT NULL CHECK (at > 0),
  id TEXT NOT NULL,
  line TEXT CHECK (line IS NULL OR length(line) <= 512),
  PRIMARY KEY (t, at, id)
) WITHOUT ROWID;
