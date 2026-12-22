import { LIVE_SCHEMA_SQL, CLOCK_ADDED_COLUMNS } from "../shared/flows-live-worker.js";
import { LEDGER_ADDED_COLUMNS } from "../shared/flows-ledger.js";
import { DOSSIER_SCHEMA_SQL } from "../shared/flows-dossier-worker.js";

export { LEDGER_ADDED_COLUMNS };

const PAYLOAD_SQL =
  "CREATE TABLE IF NOT EXISTS flows_payload (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at INTEGER NOT NULL CHECK (updated_at > 0), " +
  "chash TEXT, session TEXT, quality INTEGER NOT NULL DEFAULT 0, epoch INTEGER NOT NULL DEFAULT 0, asof INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 0)";
const LOGIN_FAILURES_SQL =
  "CREATE TABLE IF NOT EXISTS flows_login_failures (username TEXT PRIMARY KEY, failures INTEGER NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 1000000), first_at INTEGER NOT NULL CHECK (first_at > 0))";
const AI_USAGE_SQL =
  "CREATE TABLE IF NOT EXISTS flows_ai_usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0 CHECK (calls >= 0), tokens_in INTEGER NOT NULL DEFAULT 0 CHECK (tokens_in >= 0), tokens_out INTEGER NOT NULL DEFAULT 0 CHECK (tokens_out >= 0))";
const AI_USAGE_MODEL_SQL =
  "CREATE TABLE IF NOT EXISTS flows_ai_usage_model (day TEXT NOT NULL, model TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0 CHECK (calls >= 0), tokens_in INTEGER NOT NULL DEFAULT 0 CHECK (tokens_in >= 0), tokens_out INTEGER NOT NULL DEFAULT 0 CHECK (tokens_out >= 0), PRIMARY KEY (day, model))";
const AI_SUMMARY_SQL =
  "CREATE TABLE IF NOT EXISTS flows_ai_summary (scope TEXT PRIMARY KEY, text TEXT NOT NULL, llm INTEGER NOT NULL DEFAULT 0 CHECK (llm IN (0, 1)), model TEXT, fingerprint TEXT NOT NULL, guard TEXT, generated_at TEXT NOT NULL)";
const NEURON_SQL =
  "CREATE TABLE IF NOT EXISTS flows_neuron (scope TEXT PRIMARY KEY, version INTEGER NOT NULL, fingerprint TEXT NOT NULL, summary TEXT NOT NULL, ideas TEXT NOT NULL, llm INTEGER NOT NULL DEFAULT 0 CHECK (llm IN (0, 1)), model TEXT, guard TEXT, generated_at TEXT NOT NULL)";

const AI_OUTCOME_SQL =
  "CREATE TABLE IF NOT EXISTS flows_ai_outcome (day TEXT NOT NULL, surface TEXT NOT NULL, model TEXT NOT NULL, outcome TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0), ms_sum INTEGER NOT NULL DEFAULT 0 CHECK (ms_sum >= 0), ms_max INTEGER NOT NULL DEFAULT 0 CHECK (ms_max >= 0), PRIMARY KEY (day, surface, model, outcome, reason)) WITHOUT ROWID";
const AI_REJECT_SQL =
  "CREATE TABLE IF NOT EXISTS flows_ai_reject (surface TEXT NOT NULL, slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 49), at INTEGER NOT NULL CHECK (at > 0), model TEXT NOT NULL, reason TEXT NOT NULL, culprit TEXT NOT NULL CHECK (length(culprit) <= 40), PRIMARY KEY (surface, slot)) WITHOUT ROWID";

const AI_METER_SQL =
  "CREATE TABLE IF NOT EXISTS flows_ai_meter (day TEXT NOT NULL, model TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0 CHECK (calls >= 0), " +
  "exact INTEGER NOT NULL DEFAULT 0 CHECK (exact >= 0), guessed INTEGER NOT NULL DEFAULT 0 CHECK (guessed >= 0), " +
  "tokens_in INTEGER NOT NULL DEFAULT 0 CHECK (tokens_in >= 0), tokens_cached INTEGER NOT NULL DEFAULT 0 CHECK (tokens_cached >= 0), " +
  "tokens_out INTEGER NOT NULL DEFAULT 0 CHECK (tokens_out >= 0), milli INTEGER NOT NULL DEFAULT 0 CHECK (milli >= 0), PRIMARY KEY (day, model)) WITHOUT ROWID";
const AI_HOLD_SQL =
  "CREATE TABLE IF NOT EXISTS flows_ai_hold (day TEXT NOT NULL, at INTEGER NOT NULL CHECK (at > 0), id TEXT NOT NULL, model TEXT NOT NULL, " +
  "milli INTEGER NOT NULL CHECK (milli >= 0), PRIMARY KEY (day, at, id)) WITHOUT ROWID";

const FALL_DAY_SQL =
  "CREATE TABLE IF NOT EXISTS flows_fall_day (session TEXT PRIMARY KEY, written_at INTEGER NOT NULL CHECK (written_at > 0), " +
  "n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0), payload TEXT NOT NULL CHECK (length(payload) <= 262144)) WITHOUT ROWID";

const FALL_OUT_SQL =
  "CREATE TABLE IF NOT EXISTS flows_fall_out (session TEXT NOT NULL, h INTEGER NOT NULL CHECK (h >= 0 AND h <= 5), at TEXT NOT NULL, " +
  "written_at INTEGER NOT NULL CHECK (written_at > 0), n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0), stats TEXT NOT NULL CHECK (length(stats) <= 4096), " +
  "payload TEXT NOT NULL CHECK (length(payload) <= 65536), PRIMARY KEY (session, h)) WITHOUT ROWID";

const HEADLINE_SQL =
  "CREATE TABLE IF NOT EXISTS flows_headline (id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 14 AND 120), at INTEGER NOT NULL CHECK (at > 0), " +
  "day TEXT NOT NULL CHECK (length(day) = 10), source TEXT, text TEXT NOT NULL CHECK (length(text) <= 240), kind TEXT, " +
  "level INTEGER CHECK (level IS NULL OR (level >= 0 AND level <= 3)), names TEXT NOT NULL DEFAULT '[]', unsure TEXT NOT NULL DEFAULT '[]', " +
  "story TEXT NOT NULL, how TEXT NOT NULL CHECK (how IN ('model', 'rule', 'repeat')), model TEXT, v INTEGER NOT NULL) WITHOUT ROWID";
const HEADLINE_NAME_SQL =
  "CREATE TABLE IF NOT EXISTS flows_headline_name (t TEXT NOT NULL, at INTEGER NOT NULL CHECK (at > 0), id TEXT NOT NULL, " +
  "line TEXT CHECK (line IS NULL OR length(line) <= 512), PRIMARY KEY (t, at, id)) WITHOUT ROWID";

const QUARANTINE_SQL =
  "CREATE TABLE IF NOT EXISTS flows_quarantine (id INTEGER PRIMARY KEY, payload_key TEXT NOT NULL, chash TEXT, reason TEXT NOT NULL, " +
  "path TEXT NOT NULL DEFAULT '', bytes INTEGER NOT NULL DEFAULT 0 CHECK (bytes >= 0), producer TEXT NOT NULL DEFAULT '', " +
  "mode TEXT NOT NULL CHECK (mode IN ('warn', 'held')), at INTEGER NOT NULL CHECK (at > 0), " +
  "braked INTEGER NOT NULL DEFAULT 0 CHECK (braked IN (0, 1)), body TEXT)";
const MANIFEST_INSERT_SQL =
  "CREATE TRIGGER IF NOT EXISTS flows_payload_manifest_i AFTER INSERT ON flows_payload " +
  "WHEN NEW.chash IS NOT NULL AND NEW.id <> 'manifest' AND NEW.id NOT GLOB '*[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*' " +
  "BEGIN INSERT INTO flows_payload (id, payload, updated_at) VALUES ('manifest', json_object(NEW.id, " +
  "json_array(substr(NEW.chash, 1, 8), NEW.session, NEW.quality, NEW.epoch)), NEW.updated_at) " +
  "ON CONFLICT(id) DO UPDATE SET payload = json_set(CASE WHEN json_valid(payload) THEN payload ELSE '{}' END, '$.\"' || NEW.id || '\"', " +
  "json_array(substr(NEW.chash, 1, 8), NEW.session, NEW.quality, NEW.epoch)), updated_at = NEW.updated_at; END";
const MANIFEST_UPDATE_SQL =
  "CREATE TRIGGER IF NOT EXISTS flows_payload_manifest_u AFTER UPDATE ON flows_payload " +
  "WHEN (NEW.chash IS NOT NULL OR OLD.chash IS NOT NULL) AND NEW.id <> 'manifest' AND NEW.id NOT GLOB '*[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*' " +
  "BEGIN INSERT INTO flows_payload (id, payload, updated_at) VALUES ('manifest', json_object(NEW.id, " +
  "CASE WHEN NEW.chash IS NULL THEN json('null') ELSE json_array(substr(NEW.chash, 1, 8), NEW.session, NEW.quality, NEW.epoch) END), NEW.updated_at) " +
  "ON CONFLICT(id) DO UPDATE SET payload = json_set(CASE WHEN json_valid(payload) THEN payload ELSE '{}' END, '$.\"' || NEW.id || '\"', " +
  "CASE WHEN NEW.chash IS NULL THEN json('null') ELSE json_array(substr(NEW.chash, 1, 8), NEW.session, NEW.quality, NEW.epoch) END), " +
  "updated_at = NEW.updated_at; END";
const MANIFEST_DELETE_SQL =
  "CREATE TRIGGER IF NOT EXISTS flows_payload_manifest_d AFTER DELETE ON flows_payload " +
  "WHEN OLD.id <> 'manifest' AND OLD.id NOT GLOB '*[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*' " +
  "BEGIN UPDATE flows_payload SET payload = json_remove(CASE WHEN json_valid(payload) THEN payload ELSE '{}' END, '$.\"' || OLD.id || '\"') " +
  "WHERE id = 'manifest'; END";

export const PAYLOAD_ADDED_COLUMNS = Object.freeze([
  Object.freeze(["chash", "TEXT"]), Object.freeze(["session", "TEXT"]),
  Object.freeze(["quality", "INTEGER NOT NULL DEFAULT 0"]), Object.freeze(["epoch", "INTEGER NOT NULL DEFAULT 0"]),
  Object.freeze(["asof", "INTEGER NOT NULL DEFAULT 0"]), Object.freeze(["rev", "INTEGER NOT NULL DEFAULT 0"]),
]);

const NONE = Object.freeze([]);
const COLUMN_RE = /^[a-z][a-z0-9_]*$/;
const TYPE_RE = /^(?:INTEGER|TEXT|REAL)(?: NOT NULL DEFAULT (?:-?\d+(?:\.\d+)?|'[^'\\]*'))?$/;
const DDL_RE = /^CREATE (?:TABLE|TRIGGER|INDEX) IF NOT EXISTS (\w+)/;

const META = Object.freeze({
  flows_payload: { table: "flows_payload", migration: "0005_flows.sql", owner: "ingest", added: PAYLOAD_ADDED_COLUMNS },
  flows_login_failures: { table: "flows_login_failures", migration: "0005_flows.sql", owner: "auth" },
  flows_ai_usage: { table: "flows_ai_usage", migration: "0006_flows_ai_usage.sql", owner: "ai" },
  flows_ai_usage_model: { table: "flows_ai_usage_model", migration: "0009_flows_ai_usage_model.sql", owner: "ai" },
  flows_ai_summary: { table: "flows_ai_summary", migration: "0007_flows_ai_summary.sql", owner: "ai" },
  flows_neuron: { table: "flows_neuron", migration: "0008_flows_neuron.sql", owner: "ai" },
  flows_live: { table: "flows_live", migration: "0010_flows_live.sql", owner: "live" },
  flows_tape: { table: "flows_tape", migration: "0010_flows_live.sql", owner: "live" },
  flows_clock: { table: "flows_clock", migration: "0010_flows_live.sql", owner: "live", added: CLOCK_ADDED_COLUMNS },
  flows_ledger: { table: "flows_ledger", migration: "0015_flows_ledger.sql", owner: "live", added: LEDGER_ADDED_COLUMNS },
  flows_archive_immutable: { table: "flows_payload", migration: "0010_flows_live.sql", owner: "ingest" },
  flows_permanent_no_update: { table: "flows_payload", migration: "0020_flows_permanent_archive.sql", owner: "ingest" },
  flows_permanent_no_delete: { table: "flows_payload", migration: "0020_flows_permanent_archive.sql", owner: "ingest" },
  flows_dossier_cache: { table: "flows_dossier_cache", migration: "0016_flows_dossier_cache.sql", owner: "dossier" },
  flows_ai_outcome: { table: "flows_ai_outcome", migration: "0017_flows_ai_outcome.sql", owner: "ai" },
  flows_ai_reject: { table: "flows_ai_reject", migration: "0017_flows_ai_outcome.sql", owner: "ai" },
  flows_quarantine: { table: "flows_quarantine", migration: "0023_flows_quarantine.sql", owner: "ingest" },
  flows_payload_manifest_i: { table: "flows_payload", migration: "0022_flows_payload_door.sql", owner: "ingest" },
  flows_payload_manifest_u: { table: "flows_payload", migration: "0022_flows_payload_door.sql", owner: "ingest" },
  flows_payload_manifest_d: { table: "flows_payload", migration: "0022_flows_payload_door.sql", owner: "ingest" },
  flows_ai_meter: { table: "flows_ai_meter", migration: "0027_flows_ai_meter.sql", owner: "ai" },
  flows_ai_hold: { table: "flows_ai_hold", migration: "0027_flows_ai_meter.sql", owner: "ai" },
  flows_fall_day: { table: "flows_fall_day", migration: "0028_flows_fall_day.sql", owner: "fall" },
  flows_fall_out: { table: "flows_fall_out", migration: "0029_flows_fall_out.sql", owner: "fall" },
  flows_headline: { table: "flows_headline", migration: "0033_flows_judge.sql", owner: "judge" },
  flows_headline_name: { table: "flows_headline_name", migration: "0033_flows_judge.sql", owner: "judge" },
});

export function checkAdded(table, added) {
  if (!COLUMN_RE.test(String(table))) throw new TypeError("schema: " + String(table) + " is not a table name");
  if (!Array.isArray(added)) throw new TypeError("schema: " + table + " lists its added columns");
  const seen = new Set();
  for (const pair of added) {
    if (!Array.isArray(pair) || pair.length !== 2 || !COLUMN_RE.test(String(pair[0])) || !TYPE_RE.test(String(pair[1]))) {
      throw new TypeError("schema: " + table + " has an added column that is not [name, type]");
    }
    if (seen.has(pair[0])) throw new TypeError("schema: " + table + "." + pair[0] + " is added twice");
    seen.add(pair[0]);
  }
  return added;
}

export function registryOf(statements, meta = META) {
  const rows = [];
  const names = new Set();
  for (const ddl of statements) {
    const found = DDL_RE.exec(ddl);
    if (found === null) throw new TypeError("schema: a statement is not an idempotent CREATE: " + String(ddl).slice(0, 60));
    const name = found[1];
    const m = Object.hasOwn(meta, name) ? meta[name] : null;
    if (m === null) throw new TypeError("schema: " + name + " has no registry entry");
    if (names.has(name)) throw new TypeError("schema: " + name + " is declared twice");
    names.add(name);
    rows.push(Object.freeze({
      name, table: m.table, ddl, addedColumns: Object.freeze(checkAdded(m.table, [...(m.added || NONE)])),
      migration: m.migration, owner: m.owner,
    }));
  }
  const unused = Object.keys(meta).filter((name) => !names.has(name));
  if (unused.length) throw new TypeError("schema: registry entries without a statement: " + unused.join(", "));
  return Object.freeze(rows);
}

export const FLOWS_REGISTRY = registryOf([
  PAYLOAD_SQL, LOGIN_FAILURES_SQL, AI_USAGE_SQL, AI_USAGE_MODEL_SQL, AI_SUMMARY_SQL, NEURON_SQL,
  ...LIVE_SCHEMA_SQL,
  DOSSIER_SCHEMA_SQL,
  AI_OUTCOME_SQL, AI_REJECT_SQL,
  QUARANTINE_SQL, MANIFEST_INSERT_SQL, MANIFEST_UPDATE_SQL, MANIFEST_DELETE_SQL,
  AI_METER_SQL, AI_HOLD_SQL,
  FALL_DAY_SQL, FALL_OUT_SQL,
  HEADLINE_SQL, HEADLINE_NAME_SQL,
]);

export function withAddedColumns(registry, name, added, ddl = null) {
  if (!registry.some((entry) => entry.name === name)) throw new TypeError("schema: " + name + " is not in the registry");
  return Object.freeze(registry.map((entry) => (entry.name !== name ? entry : Object.freeze({
    ...entry, ddl: ddl === null ? entry.ddl : ddl, addedColumns: Object.freeze(checkAdded(entry.table, [...entry.addedColumns, ...added])),
  }))));
}

export const FLOWS_SCHEMA_SQL = Object.freeze(FLOWS_REGISTRY.map((entry) => entry.ddl));

export function columnProbe(table) {
  checkAdded(table, NONE);
  return "PRAGMA table_info(" + table + ")";
}

export const upgradeTables = (registry = FLOWS_REGISTRY) =>
  [...new Set(registry.filter((entry) => entry.addedColumns.length > 0).map((entry) => entry.table))];

export const addedOf = (registry, table) => registry.find((entry) => entry.table === table && entry.addedColumns.length > 0)?.addedColumns ?? NONE;

export async function upgradeColumns(db, table, added, known = null) {
  if (!db) return [];
  checkAdded(table, added);
  let have = new Set();
  try {
    const info = known && Array.isArray(known.results) ? known : await db.prepare(columnProbe(table)).all();
    have = new Set(((info && info.results) || []).map((r) => r && r.name));
  } catch {
    have = new Set();
  }
  const done = [];
  for (const [column, type] of added) {
    if (have.has(column)) continue;
    try {
      await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
      done.push(column);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/duplicate column/i.test(message)) throw error;
    }
  }
  return done;
}

export async function applySchema(db, registry = FLOWS_REGISTRY) {
  const tables = upgradeTables(registry);
  const statements = [...registry.map((entry) => entry.ddl), ...tables.map(columnProbe)];
  const results = await db.batch(statements.map((sql) => db.prepare(sql)));
  const added = {};
  for (let i = 0; i < tables.length; i++) {
    const done = await upgradeColumns(db, tables[i], addedOf(registry, tables[i]), results && results[registry.length + i]);
    if (done.length) added[tables[i]] = done;
  }
  return added;
}
