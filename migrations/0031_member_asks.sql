CREATE TABLE IF NOT EXISTS member_asks (
  member_id TEXT PRIMARY KEY NOT NULL CHECK (length(member_id) BETWEEN 3 AND 32 AND member_id NOT GLOB '*[^a-z0-9_.-]*'),
  kid INTEGER NOT NULL CHECK (typeof(kid) = 'integer' AND kid BETWEEN 0 AND 4294967295),
  iv TEXT NOT NULL CHECK (typeof(iv) = 'text' AND length(iv) = 16 AND iv NOT GLOB '*[^A-Za-z0-9_-]*'),
  ct TEXT NOT NULL CHECK (typeof(ct) = 'text' AND length(ct) = 20480 AND ct NOT GLOB '*[^A-Za-z0-9_-]*'),
  ver INTEGER NOT NULL CHECK (typeof(ver) = 'integer' AND ver >= 1),
  session TEXT CHECK (session IS NULL OR (length(session) = 10 AND session NOT GLOB '*[^0-9-]*')),
  updated_ms INTEGER NOT NULL
);
