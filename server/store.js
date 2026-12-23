import { nightlyFreshMeta, TICKER_RE } from "../shared/flows-live.js";
import { NIGHTLY_ROW_SQL, nightlyLedger, batchWithClock, batchWithLedger } from "../shared/flows-live-worker.js";
import { DOOR_LIMITS } from "../shared/flows-door.js";
import { quotesPrevKey } from "../shared/flows-preclose.js";
import { errorText } from "../shared/flows-log.js";

export const DATED_ARCHIVE_KEY_RE = /^(board:(long|short)|scores|odds-log):\d{4}-\d{2}-\d{2}$/;

export const INGEST_VIEW_KEY_RE = /^board:(long|short|watch)$|^board:(long|short):\d{4}-\d{2}-\d{2}$|^(scores|odds-log):\d{4}-\d{2}-\d{2}$|^scoretrack$|^calib$|^dispersion$|^relations$|^field-map$|^tide-daily$|^market-dossier$|^rotation-flow$|^voldesk$|^voldesk-stance$|^deepen$|^reports$|^oracle-top$|^oracle-norm$|^flowlab-roots$|^flowlab-venues$|^flowlab-screen$|^flowlab-groups$|^flowlab-corr$|^eventrisk$|^er-sectors$|^flowalerts$|^pulse$|^political$|^positioning$|^record$|^movers$|^market$|^unusual$|^events$|^macro$|^pm$|^sector:trix$|^sector:premium$|^news$|^brief$|^meta$|^universe-prev$|^universe-x$|^universe$|^regime$|^ideas$|^ideas(-out)?:\d{4}-\d{2}-\d{2}(:r\d+)?$|^focus$|^roster$|^names$/;

export const INGEST_META_KEYS_MAX = 96;
export const INGEST_LIST_KINDS = Object.freeze(["card", "card-x", "hist", "oracle", "quotes", "logo"]);
export const INGEST_LIST_MAX = 2000;

const INGEST_META_SQL =
  "SELECT id, updated_at, length(payload) AS bytes, json_extract(payload, '$.sessionDate') AS session, " +
  "json_extract(payload, '$.generatedAt') AS generated, json_extract(payload, '$.status') AS status " +
  "FROM flows_payload WHERE id IN (";

export const coverageSql = (keys) => "SELECT id, updated_at, length(payload) AS bytes, " +
  "CASE WHEN json_valid(payload) THEN json_extract(payload, '$.sessionDate') END AS session, " +
  "CASE WHEN id = 'deepen' AND json_valid(payload) THEN json_extract(payload, '$.summary') END AS summary " +
  "FROM flows_payload WHERE id IN (" + keys.map((k) => `'${k}'`).join(", ") + ")";

const ARCHIVE_INSERT_SQL =
  "INSERT INTO flows_payload (id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING";

const UPSERT_SQL =
  "INSERT INTO flows_payload (id, payload, updated_at) VALUES (?, ?, ?) " +
  "ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at, " +
  "chash = NULL, session = NULL, quality = 0, epoch = 0, asof = 0, rev = flows_payload.rev + 1";

const DELETE_SQL = "DELETE FROM flows_payload WHERE id = ?";

const DELETE_QUOTES_SQL = "DELETE FROM flows_payload WHERE id IN (?, ?)";

export const KEEP_PREVIOUS_SQL =
  "INSERT INTO flows_payload (id, payload, updated_at, chash, session, quality, epoch, asof, rev) " +
  "SELECT ?2, payload, updated_at, chash, session, quality, epoch, asof, 1 FROM flows_payload " +
  "WHERE id = ?1 AND json_valid(payload) AND json_extract(payload, '$.sessionDate') < ?3 " +
  "ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at, chash = excluded.chash, " +
  "session = excluded.session, quality = excluded.quality, epoch = excluded.epoch, asof = excluded.asof, rev = flows_payload.rev + 1";

const DOOR_UPSERT_SQL =
  "INSERT INTO flows_payload (id, payload, updated_at, chash, session, quality, epoch, asof, rev) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1) " +
  "ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at, chash = excluded.chash, " +
  "session = excluded.session, quality = excluded.quality, epoch = excluded.epoch, asof = excluded.asof, rev = flows_payload.rev + 1";

const DOOR_CAS_SQL =
  " WHERE flows_payload.chash IS NOT excluded.chash AND (excluded.epoch, COALESCE(excluded.session, ''), excluded.quality, excluded.asof) >= " +
  "(COALESCE(flows_payload.epoch, 0), COALESCE(flows_payload.session, ''), COALESCE(flows_payload.quality, 0), COALESCE(flows_payload.asof, 0))";

const DOOR_TUPLE_SQL =
  "SELECT id, chash, session, quality, epoch, asof, rev, length(payload) AS bytes FROM flows_payload WHERE id IN (";

const UNIVERSE_NAMES_SQL = "SELECT json_extract(payload, '$.t') AS names FROM flows_payload WHERE id = 'universe'";

const PICKED = Object.freeze({ expiries: "$.engine.expiries", event: "$.engine.event", congress: "$.panels.congress" });

const pickSql = (path, n) =>
  "SELECT id, CASE WHEN json_valid(payload) THEN json_extract(payload, '$.sessionDate') END AS session, " +
  "CASE WHEN json_valid(payload) THEN json_extract(payload, '" + path + "') END AS part FROM flows_payload WHERE id IN (" + marks(n) + ")";

export const DESK_IDS_MAX = 99;

const DESK_NIGHTLY_SQL =
  "SELECT id, payload, updated_at, NULL AS read_at, session, NULL AS cadence_s, NULL AS source, NULL AS writer FROM flows_payload WHERE id IN (";

const DESK_LIVE_SQL =
  "SELECT id, payload, updated_at, read_at, session, cadence_s, source, writer FROM flows_live WHERE id IN (";

const FIRST_ID_SQL = "SELECT id FROM flows_payload WHERE id >= ? AND id < ? ORDER BY id LIMIT 1";

const HAVE_SQL = "SELECT id, chash FROM flows_payload WHERE id IN (";

const PLAN_UPSERT_SQL =
  "INSERT INTO flows_payload (id, payload, updated_at) VALUES ('plan', ?, ?) " +
  "ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at " +
  "WHERE COALESCE(json_extract(flows_payload.payload, '$.session'), '') <= COALESCE(json_extract(excluded.payload, '$.session'), '')";

const PLAN_READ_SQL = "SELECT payload, updated_at FROM flows_payload WHERE id = 'plan'";

const RING_INSERT_SQL =
  "INSERT INTO flows_quarantine (payload_key, chash, reason, path, bytes, producer, mode, at, braked, body) " +
  "SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, CASE WHEN b.n >= ?9 THEN 1 ELSE 0 END, CASE WHEN b.n >= ?9 THEN NULL ELSE ?10 END " +
  "FROM (SELECT count(*) AS n FROM flows_quarantine WHERE id > COALESCE((SELECT max(id) FROM flows_quarantine), 0) - ?11 " +
  "AND producer = ?6 AND reason = ?3) AS b";

const RING_PRUNE_SQL =
  "DELETE FROM flows_quarantine WHERE id <= COALESCE((SELECT max(id) FROM flows_quarantine), 0) - ?";

const RING_CLEAR_SQL =
  "UPDATE flows_quarantine SET body = NULL WHERE body IS NOT NULL " +
  "AND id <= COALESCE((SELECT max(id) FROM flows_quarantine), 0) - ?1 " +
  "AND id > COALESCE((SELECT max(id) FROM flows_quarantine), 0) - ?1 - ?2";

const TRANSIENT_RE = /quota|exceeded|overload|time[ds]? ?out|temporar|unavailable|network|connection|reset|locked|busy|internal error|\b7500\b|too many requests/i;

const marks = (n) => Array.from({ length: n }, () => "?").join(", ");

const quotesTicker = (key) => { const m = /^quotes:(.+)$/.exec(key); return m ? m[1] : null; };

function keepPrevious(env, key, payload) {
  const ticker = quotesTicker(key), session = ticker ? /"sessionDate":"(\d{4}-\d{2}-\d{2})"/.exec(payload.slice(0, 400)) : null;
  return session ? env.DB.prepare(KEEP_PREVIOUS_SQL).bind(key, quotesPrevKey(ticker), session[1]) : null;
}

const batches = (prepared, most) => {
  const out = [];
  let held = most;
  for (const g of prepared) {
    const n = g.kept ? 2 : 1;
    if (held + n > most) { out.push([]); held = 0; }
    out[out.length - 1].push(g);
    held += n;
  }
  return out;
};

const chunks = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

export function ingestKeyParts(key) {
  const tickerKey = /^(card|card-x|hist|oracle|quotes|logo):/.exec(key);
  const card = tickerKey ? key.slice(tickerKey[0].length) : null;
  return { tickerKey, valid: card !== null ? TICKER_RE.test(card) : INGEST_VIEW_KEY_RE.test(key) };
}

export function ingestListSql(kinds) {
  return "SELECT id, updated_at, json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.generatedAt') AS generated, " +
    "json_extract(payload, '$.status') AS status FROM flows_payload WHERE " +
    kinds.map((k) => `(id >= '${k}:' AND id < '${k};')`).join(" OR ") + ` LIMIT ${INGEST_LIST_MAX + 1}`;
}

export const NIGHT_STAMPS_SQL = "SELECT id, json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.generatedAt') AS built " +
  "FROM flows_payload WHERE id IN ('meta', 'board:long', 'board:short') AND json_valid(payload)";

export const NIGHT_BOARDS_SQL = Object.freeze([
  "SELECT payload FROM flows_payload WHERE id = 'board:long'",
  "SELECT payload FROM flows_payload WHERE id = 'board:short'",
  "SELECT payload FROM flows_payload WHERE id = 'universe'",
]);

export const MARKET_STAMP_SQL = "SELECT json_extract(payload, '$.session') AS session, json_extract(payload, '$.generatedAt') AS built, " +
  "json_extract(payload, '$.print') AS print FROM flows_payload WHERE id = 'market-dossier' AND json_valid(payload)";

export const MARKET_DOSSIER_SQL = "SELECT payload FROM flows_payload WHERE id = 'market-dossier'";

export const JUDGE_SQL = Object.freeze({
  stamps: "SELECT id, updated_at FROM flows_payload WHERE id = 'news'",
  stored: "SELECT payload FROM flows_payload WHERE id = ?",
  sectors: "SELECT json_extract(payload, '$.t') AS t, json_extract(payload, '$.sec') AS sec, json_extract(payload, '$.sectors') AS sectors FROM flows_payload WHERE id = 'universe'",
  usual: "SELECT json_extract(payload, '$.t') AS t, json_extract(payload, '$.cols.sig') AS sig, json_extract(payload, '$.units.sig[1]') AS scale FROM flows_payload WHERE id = 'universe'",
});

export const NAME_LIST_MAX_NAMES = 1000;

export const NAME_LIST_CHUNK = 90;

export const nameListSql = (n) => "SELECT id, updated_at, json_extract(payload, '$.sessionDate') AS session, json_extract(payload, '$.generatedAt') AS generated, " +
  "json_extract(payload, '$.status') AS status FROM flows_payload WHERE id IN (" + marks(n) + ")";

export function nameListIds(names, kinds) {
  const seen = new Set();
  const ids = [];
  for (const t of Array.isArray(names) ? names.slice(0, NAME_LIST_MAX_NAMES) : []) {
    if (typeof t !== "string" || !TICKER_RE.test(t) || seen.has(t)) continue;
    seen.add(t);
    for (const kind of kinds) ids.push(`${kind}:${t}`);
  }
  return { ids, cut: Array.isArray(names) && names.length > NAME_LIST_MAX_NAMES, through: Array.isArray(names) ? Math.min(names.length, NAME_LIST_MAX_NAMES) : 0 };
}

export function ingestListing(rows, max = INGEST_LIST_MAX) {
  const keys = {};
  let n = 0;
  for (const r of rows.slice(0, max)) {
    if (!ingestKeyParts(r.id).valid || r.status === "pending") continue;
    keys[r.id] = { present: true, sessionDate: typeof r.session === "string" ? r.session : null,
      generatedAt: typeof r.generated === "string" ? r.generated : null, updatedAt: Number(r.updated_at) || 0 };
    n++;
  }
  return { keys, listed: n, truncated: rows.length > max };
}

export function ingestMetadata(asked, rows) {
  const byId = new Map((rows || []).map((r) => [r.id, r]));
  const keys = {};
  for (const key of asked) {
    const r = byId.get(key);
    keys[key] = r && r.status !== "pending"
      ? { present: true, sessionDate: typeof r.session === "string" ? r.session : null,
          generatedAt: typeof r.generated === "string" ? r.generated : null,
          updatedAt: Number(r.updated_at) || 0, bytes: Number(r.bytes) || 0 }
      : { present: false };
  }
  return keys;
}

export function partsSql(kinds, n) {
  const arms = Object.entries(kinds).map(([head, paths]) => {
    if (!/^[a-z-]+:?$/.test(head) || !paths.every((p) => /^\$\.[A-Za-z0-9_.]+$/.test(p))) throw new Error("a part is named by a plain path");
    return `WHEN id ${head.endsWith(":") ? `GLOB '${head}*'` : `= '${head}'`} THEN json_extract(payload, ${paths.map((p) => `'${p}'`).join(", ")})`;
  });
  return `SELECT id, updated_at, CASE ${arms.join(" ")} END AS part FROM flows_payload WHERE id IN (${marks(n)})`;
}

export const storedFrom = (row) => (row && row.payload
  ? { payload: row.payload, updatedAt: row.updated_at, fresh: nightlyFreshMeta(row) }
  : null);

export function createFlowsStore({ ensureFlowsTables }) {
  return Object.freeze({
    async read(env, key, trace) {
      if (!env.DB) { if (trace) trace.failed = true; return null; }
      await ensureFlowsTables(env);
      const row = await env.DB.prepare(NIGHTLY_ROW_SQL).bind(key).first()
        .catch(() => { if (trace) trace.failed = true; return null; });
      return storedFrom(row);
    },

    async readMany(env, keys) {
      if (!env.DB) return null;
      await ensureFlowsTables(env);
      const sql = NIGHTLY_ROW_SQL.replace("payload, updated_at,", "id, payload, updated_at,").replace("WHERE id = ?", "WHERE id IN (" + marks(keys.length) + ")");
      const rows = await env.DB.prepare(sql).bind(...keys).all().catch(() => null);
      if (!rows) return null;
      return new Map((rows.results || []).map((r) => [r.id, storedFrom(r)]));
    },

    async readDesk(env, nightly, live, now = Date.now()) {
      if (!env.DB) return null;
      await ensureFlowsTables(env);
      const parts = [], ids = [];
      if (nightly.length) { parts.push(DESK_NIGHTLY_SQL + marks(nightly.length) + ")"); ids.push(...nightly); }
      if (live.length) { parts.push(DESK_LIVE_SQL + marks(live.length) + ")"); ids.push(...live); }
      if (!parts.length) return { rows: new Map(), clock: null };
      if (ids.length > DESK_IDS_MAX) throw new RangeError("a desk reads at most " + DESK_IDS_MAX + " rows");
      const { results, clock } = await batchWithClock(env.DB, [env.DB.prepare(parts.join(" UNION ALL ")).bind(...ids)], now);
      if (!results) return null;
      return { rows: new Map(((results[0] && results[0].results) || []).map((r) => [r.id, r])), clock };
    },

    async readWithFirst(env, key, family) {
      if (!env.DB) return null;
      await ensureFlowsTables(env);
      const out = await env.DB.batch([env.DB.prepare(NIGHTLY_ROW_SQL).bind(key), env.DB.prepare(FIRST_ID_SQL).bind(family + ":", family + ";")]).catch(() => null);
      if (!out) return null;
      const one = (r) => (r && Array.isArray(r.results) && r.results[0]) || null, first = one(out[1]);
      return { row: storedFrom(one(out[0])), first: first && typeof first.id === "string" ? first.id : null };
    },

    async pick(env, keys, part) {
      if (!env.DB) return null;
      const path = PICKED[part];
      if (!path) throw new RangeError("no such part of a card: " + part);
      await ensureFlowsTables(env);
      const statements = chunks(keys, NAME_LIST_CHUNK).map((g) => env.DB.prepare(pickSql(path, g.length)).bind(...g));
      const results = await env.DB.batch(statements).catch(() => null);
      if (!results) return null;
      return new Map(results.flatMap((r) => (r && r.results) || []).map((r) => [r.id, { session: r.session || null, part: r.part === undefined ? null : r.part }]));
    },

    async readParts(env, ids, kinds) {
      if (!env.DB) return null;
      await ensureFlowsTables(env);
      const statements = chunks(ids, NAME_LIST_CHUNK).map((g) => env.DB.prepare(partsSql(kinds, g.length)).bind(...g));
      const results = await env.DB.batch(statements).catch(() => null);
      return results ? results.flatMap((r) => (r && r.results) || []) : null;
    },

    async metadata(env, asked) {
      const rows = await env.DB.prepare(INGEST_META_SQL + asked.map(() => "?").join(", ") + ")").bind(...asked).all()
        .catch(() => null);
      return rows ? ingestMetadata(asked, rows.results) : null;
    },

    async listing(env, kinds, names = null) {
      if (Array.isArray(names)) {
        const { ids, cut, through } = nameListIds(names, kinds);
        if (!ids.length) return { keys: {}, listed: 0, truncated: cut, through };
        const statements = chunks(ids, NAME_LIST_CHUNK).map((g) => env.DB.prepare(nameListSql(g.length)).bind(...g));
        const results = await env.DB.batch(statements).catch(() => null);
        if (!results) return null;
        const listed = ingestListing(results.flatMap((r) => (r && r.results) || []), ids.length);
        return { ...listed, truncated: cut, through };
      }
      const rows = await env.DB.prepare(ingestListSql(kinds)).all().catch(() => null);
      return rows ? ingestListing(rows.results || []) : null;
    },

    async remove(env, key) {
      const ticker = quotesTicker(key);
      const result = await (ticker ? env.DB.prepare(DELETE_QUOTES_SQL).bind(key, quotesPrevKey(ticker)) : env.DB.prepare(DELETE_SQL).bind(key)).run();
      return result && result.meta ? Number(result.meta.changes) || 0 : 0;
    },

    async createArchive(env, key, payload, at) {
      const written = await env.DB.prepare(ARCHIVE_INSERT_SQL).bind(key, payload, at).run();
      return written && written.meta ? Number(written.meta.changes) || 0 : 0;
    },

    async write(env, key, payload, at) {
      const upsert = env.DB.prepare(UPSERT_SQL).bind(key, payload, at);
      const landing = key === "meta" ? nightlyLedger(env.DB, JSON.parse(payload), at) : null, kept = keepPrevious(env, key, payload);
      if (landing) await batchWithLedger(env.DB, [upsert], landing);
      else if (kept) await env.DB.batch([kept, upsert]);
      else await upsert.run();
    },

    async doorRead(env, ids, { names = false } = {}) {
      const groups = chunks(ids, DOOR_LIMITS.haveItems);
      const statements = groups.map((g) => env.DB.prepare(DOOR_TUPLE_SQL + marks(g.length) + ")").bind(...g));
      if (names) statements.push(env.DB.prepare(UNIVERSE_NAMES_SQL));
      if (!statements.length) return { stored: new Map(), names: null };
      const results = await env.DB.batch(statements);
      const stored = new Map();
      for (let i = 0; i < groups.length; i++) for (const r of (results[i] && results[i].results) || []) stored.set(r.id, r);
      let list = null;
      if (names) {
        const row = ((results[groups.length] && results[groups.length].results) || [])[0];
        try { const parsed = row && typeof row.names === "string" ? JSON.parse(row.names) : null; list = Array.isArray(parsed) ? parsed : null; }
        catch { list = null; }
      }
      return { stored, names: list };
    },

    async doorWrite(env, key, payload, at, m, { enforce = false } = {}) {
      const upsert = env.DB.prepare(DOOR_UPSERT_SQL + (enforce ? DOOR_CAS_SQL : ""))
        .bind(key, payload, at, m.chash, m.session, m.quality, m.epoch, m.asof);
      const landing = key === "meta" ? nightlyLedger(env.DB, JSON.parse(payload), at) : null, kept = keepPrevious(env, key, payload);
      const done = landing ? await batchWithLedger(env.DB, [upsert], landing) : kept ? await env.DB.batch([kept, upsert]) : await upsert.run();
      const first = Array.isArray(done) ? done[kept && !landing ? 1 : 0] : done;
      return first && first.meta ? Number(first.meta.changes) || 0 : 0;
    },

    async doorBatch(env, items, at, { enforce = false } = {}) {
      const out = new Array(items.length);
      const prepared = items.map((it, index) => ({
        index,
        kept: keepPrevious(env, it.key, it.payload),
        stmt: env.DB.prepare(DOOR_UPSERT_SQL + (enforce ? DOOR_CAS_SQL : ""))
          .bind(it.key, it.payload, at, it.m.chash, it.m.session, it.m.quality, it.m.epoch, it.m.asof),
      }));
      let trips = 0;
      let failed = 0;
      const commit = async (group) => {
        trips++;
        try {
          const done = await env.DB.batch(group.flatMap((g) => (g.kept ? [g.kept, g.stmt] : [g.stmt])));
          let i = 0;
          for (const g of group) { if (g.kept) i++; const own = done && done[i++]; out[g.index] = { ok: true, changed: own && own.meta ? Number(own.meta.changes) || 0 : 0 }; }
        } catch (error) {
          const message = errorText(error);
          failed++;
          if (TRANSIENT_RE.test(message) || failed > DOOR_LIMITS.bisectBudget) throw error;
          if (group.length === 1) { out[group[0].index] = { ok: false, message }; return; }
          const mid = group.length >> 1;
          await commit(group.slice(0, mid));
          await commit(group.slice(mid));
        }
      };
      for (const group of batches(prepared, DOOR_LIMITS.statementsPerBatch)) await commit(group);
      return { results: out, trips };
    },

    async have(env, pairs) {
      const ids = pairs.map((p) => p.key);
      const rows = await env.DB.prepare(HAVE_SQL + marks(ids.length) + ")").bind(...ids).all();
      const held = new Map(((rows && rows.results) || []).map((r) => [r.id, r.chash]));
      return pairs.map((p) => ({ key: p.key, have: typeof held.get(p.key) === "string" && held.get(p.key) === p.chash }));
    },

    async planWrite(env, text, at) {
      const written = await env.DB.prepare(PLAN_UPSERT_SQL).bind(text, at).run();
      return written && written.meta ? Number(written.meta.changes) || 0 : 0;
    },

    async planRead(env) {
      const row = await env.DB.prepare(PLAN_READ_SQL).first();
      return row && row.payload ? { payload: row.payload, updatedAt: row.updated_at } : null;
    },

    async quarantine(env, events, at) {
      if (!events.length) return 0;
      const inserts = events.map((e) => env.DB.prepare(RING_INSERT_SQL).bind(
        e.key, e.chash || null, e.code, String(e.path || "").slice(0, DOOR_LIMITS.pathChars), Number(e.bytes) || 0, e.producer || "",
        e.mode, at, DOOR_LIMITS.brakeAfter, e.body || null, DOOR_LIMITS.brakeWindow,
      ));
      for (const group of chunks(inserts, DOOR_LIMITS.statementsPerBatch - 2)) await env.DB.batch(group);
      await env.DB.batch([
        env.DB.prepare(RING_PRUNE_SQL).bind(DOOR_LIMITS.ringSize),
        env.DB.prepare(RING_CLEAR_SQL).bind(DOOR_LIMITS.ringBodies, events.length),
      ]);
      return events.length;
    },
  });
}
