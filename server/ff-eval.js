import { LIMITS, METRICS, PAYLOADS, REGISTRY_VERSION, SWITCHES } from "../shared/ff-contract.js";
import { ENGINE_VERSION, evaluateSafe } from "../shared/ff-engine.js";
import { compileWire } from "../shared/ff-grammar.js";
import { compileHouse, HOUSE_WIRES, houseRows } from "../shared/ff-house.js";
import { SESSIONS_PER_WEEK, calibrationVerdict, expectedHitsPerNight, scaledInt, unscaled } from "../shared/ff-stats.js";
import { isSession, marketPhase, nightlyDeadline, nightlyFinal, prevSession, sessionOf, sessionsBetween } from "../shared/ff-session.js";

export const EVAL_VERSION = "ff-eval/1";

export const EVAL_LIMITS = Object.freeze({
  wires: LIMITS.armedMemberWiresGlobal + 64,
  states: 200000,
  hits: 20000,
  firstLooks: 5000,
  leaseMs: 600000,
  attempts: 3,
  liveRows: 180,
  gapWires: LIMITS.armedMemberWiresGlobal + 64,
  recordHits: 200000,
  confirmHits: 4000,
  confirmShare: 0.7,
  tailMargin: 8,
  confirmTailSessions: 4,
  calibrationMaxAge: 5,
  recordMinSessions: 20,
  calibrationAlpha: 0.001,
});

export const HOLD_REASONS = Object.freeze(["calibration_outside", "record_outside", "calibration_warming"]);

export const HOUSE_SESSION_CAP = HOUSE_WIRES.reduce((n, w) => n + LIMITS.hitsPerHouseWirePerSession[w.body.cadence] + (w.catchup === true ? LIMITS.hitsPerHouseWirePerSession.nightly : 0), 0);

export const hitTails = (sessions = 1) => Object.freeze({
  house: HOUSE_SESSION_CAP * sessions + EVAL_LIMITS.tailMargin,
  member: LIMITS.hitsPerMemberPerSession * sessions + EVAL_LIMITS.tailMargin,
});

export const EVAL_SQL = Object.freeze({
  armed: "SELECT w.id, w.member_id, w.title, w.current_version AS version, v.template, v.cadence, v.ast_json, v.sentence, v.effective_session " +
    "FROM ff_wire w JOIN ff_wire_version v ON v.wire_id = w.id AND v.version = w.current_version " +
    `WHERE w.layer = 'member' AND w.status = 'armed' AND v.cadence = ? ORDER BY w.id LIMIT ${EVAL_LIMITS.wires}`,
  states: "SELECT s.wire_id, s.subject, s.version, s.phase, s.cnt, s.last_session, s.cool_until, s.detector_json " +
    "FROM ff_wire w CROSS JOIN ff_wire_version v ON v.wire_id = w.id AND v.version = w.current_version CROSS JOIN ff_state s ON s.wire_id = w.id " +
    `WHERE w.status = 'armed' AND (v.cadence = ?1 OR ?1 = 'nightly') ORDER BY s.wire_id, s.subject LIMIT ${EVAL_LIMITS.states}`,
  hits: "SELECT h.wire_id, h.member_id, h.dedupe_key FROM ff_hit h " +
    "WHERE h.stream = 'house' AND h.seq > (SELECT COALESCE(MAX(seq), 0) FROM ff_hit WHERE stream = 'house') - ?3 AND h.session = ?1 " +
    "UNION ALL SELECT h.wire_id, h.member_id, h.dedupe_key FROM (SELECT DISTINCT w.member_id FROM ff_wire w JOIN ff_wire_version v ON v.wire_id = w.id AND v.version = w.current_version " +
    "WHERE w.layer = 'member' AND w.status = 'armed' AND (v.cadence = ?2 OR ?2 = 'nightly')) m " +
    "CROSS JOIN ff_hit h ON h.stream = m.member_id AND h.seq > (SELECT COALESCE(MAX(seq), 0) FROM ff_hit WHERE stream = m.member_id) - ?4 " +
    `WHERE h.session = ?1 LIMIT ${EVAL_LIMITS.hits}`,
  firstLooks: "SELECT w.id AS wire_id, w.current_version AS version, " +
    "(SELECT MIN(r.session) FROM ff_receipt r WHERE r.wire_id = w.id AND r.version = w.current_version AND r.status = 'evaluated') AS session " +
    "FROM ff_wire w JOIN ff_wire_version v ON v.wire_id = w.id AND v.version = w.current_version " +
    `WHERE w.status = 'armed' AND (v.cadence = ?1 OR ?1 = 'nightly') LIMIT ${EVAL_LIMITS.firstLooks}`,
  recordReceipts: "SELECT w.id AS wire_id, w.current_version AS version, v.cadence, v.ast_json, " +
    "COALESCE(SUM(r.hits_capped), 0) AS capped, COALESCE(SUM(r.status = 'evaluated'), 0) AS sessions, " +
    "COALESCE(SUM(CASE WHEN r.status = 'evaluated' THEN r.names_evaluated END), 0) AS names_evaluated, " +
    "COALESCE(SUM(CASE WHEN r.status = 'evaluated' THEN r.names_absent END), 0) AS names_absent " +
    "FROM ff_wire w JOIN ff_wire_version v ON v.wire_id = w.id AND v.version = w.current_version " +
    "LEFT JOIN ff_receipt r ON r.wire_id = w.id AND r.version = w.current_version " +
    `WHERE w.status = 'armed' GROUP BY w.id ORDER BY w.id LIMIT ${EVAL_LIMITS.wires}`,
  recordHits: `SELECT wire_id, wire_version AS version, fired_at - data_as_of AS lat_ms FROM ff_hit WHERE withdrawn_at IS NULL LIMIT ${EVAL_LIMITS.recordHits}`,
  recordConfirms: "SELECT h.wire_id, h.wire_version AS version, COALESCE(SUM(c.status = 'confirmed'), 0) AS confirmed, COALESCE(SUM(c.status = 'not_confirmed'), 0) AS refuted " +
    `FROM ff_confirm c JOIN ff_hit h ON h.hit_id = c.hit_id GROUP BY h.wire_id, h.wire_version LIMIT ${EVAL_LIMITS.wires}`,
  windowHits: "SELECT h.hit_id, h.subject, h.session FROM ff_hit h " +
    "WHERE h.stream = 'house' AND h.seq > (SELECT COALESCE(MAX(seq), 0) FROM ff_hit WHERE stream = 'house') - ?2 AND h.session = ?1 AND h.subject LIKE 'c:%' AND h.withdrawn_at IS NULL " +
    "UNION ALL SELECT h.hit_id, h.subject, h.session FROM (SELECT DISTINCT member_id FROM ff_wire WHERE layer = 'member') m " +
    "CROSS JOIN ff_hit h ON h.stream = m.member_id AND h.seq > (SELECT COALESCE(MAX(seq), 0) FROM ff_hit WHERE stream = m.member_id) - ?3 " +
    `WHERE h.session = ?1 AND h.subject LIKE 'c:%' AND h.withdrawn_at IS NULL LIMIT ${EVAL_LIMITS.confirmHits}`,
  memberSwitches: "SELECT scope, target, state, reason FROM ff_switches WHERE scope = 'member' AND state <> 'on' LIMIT 500",
  houseWire: "INSERT OR IGNORE INTO ff_wire (id, layer, member_id, title, status, status_at, current_version, origin, created_at) VALUES (?, 'house', NULL, ?, 'armed', ?, ?, NULL, ?)",
  houseVersion: "INSERT OR IGNORE INTO ff_wire_version (wire_id, version, template, cadence, scope_kind, control, exp_week, clause_hash, ast_json, ast_hash, sentence, registry_version, effective_session, created_at) " +
    "VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)",
  houseAdvance: "UPDATE ff_wire SET current_version = ?2, status_at = ?3 WHERE id = ?1 AND layer = 'house' AND current_version < ?2",
  houseRecords: "SELECT wire_id, version, firings, sessions FROM ff_record WHERE period = 'all' AND wire_id IN (" + HOUSE_WIRES.map(() => "?").join(", ") + ")",
  armedIds: `SELECT w.id, v.version FROM ff_wire w JOIN ff_wire_version v ON v.wire_id = w.id AND v.version = w.current_version WHERE w.status = 'armed' AND v.cadence = 'nightly' ORDER BY w.id LIMIT ${EVAL_LIMITS.gapWires}`,
});

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const finite = (x) => typeof x === "number" && Number.isFinite(x);
const isDay = (d) => typeof d === "string" && DAY_RE.test(d);
const DAY_MS = 86400000;
const daysBetween = (from, to) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY_MS);
const rowsOf = (result) => (result && Array.isArray(result.results) ? result.results : []);
const parseJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const metaOf = (result, key) => {
  const n = result && result.meta ? Number(result.meta[key]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function meterDb(db) {
  const tally = { read: 0, written: 0, trips: 0 };
  const note = (result) => {
    tally.read += metaOf(result, "rows_read");
    tally.written += metaOf(result, "rows_written");
    return result;
  };
  const wrap = (statement) => Object.freeze({
    raw: statement,
    bind: (...values) => wrap(statement.bind(...values)),
    async all() {
      tally.trips++;
      return note(await statement.all());
    },
    async run() {
      tally.trips++;
      return note(await statement.run());
    },
    async first(column) {
      tally.trips++;
      const result = note(await statement.all());
      const row = result && Array.isArray(result.results) && result.results.length ? result.results[0] : null;
      if (column === undefined) return row;
      return row && Object.hasOwn(row, column) ? row[column] : null;
    },
  });
  const metered = Object.freeze({
    prepare: (sql) => wrap(db.prepare(sql)),
    async batch(statements) {
      tally.trips++;
      const results = await db.batch(statements.map((st) => (st && st.raw ? st.raw : st)));
      for (const result of results) note(result);
      return results;
    },
  });
  return { db: metered, tally };
}

export function quantileOf(sorted, q) {
  if (!sorted.length) return null;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

const subjectKindOfBody = (astJson) => {
  const body = parseJson(astJson);
  const all = body && Array.isArray(body.all) ? body.all.map((c) => METRICS.find((m) => m.id === (c && c.m))) : [];
  if (!all.length || all.some((m) => !m)) return null;
  return all.some((m) => m.subject === "window") ? "window" : all.some((m) => m.subject === "sector") ? "sector" : "ticker";
};

export function recordsOf({ wires, hits, confirms, calibration = null, at }) {
  const key = (r) => r.wire_id + "@" + r.version;
  const lats = new Map();
  for (const h of hits) {
    const list = lats.get(key(h)) || [];
    if (finite(h.lat_ms) && h.lat_ms >= 0) list.push(h.lat_ms / 1000);
    else list.push(null);
    lats.set(key(h), list);
  }
  const conf = new Map(confirms.map((c) => [key(c), c]));
  const out = [];
  for (const w of wires) {
    const reasons = {};
    const fired = lats.get(key(w)) || [];
    const timed = fired.filter((x) => x !== null).sort((a, b) => a - b);
    const subjects = w.names_evaluated + w.names_absent;
    const coverage = subjects > 0 ? Math.round((w.names_evaluated / subjects) * 10000) / 10000 : null;
    if (coverage === null) reasons.coverage = "no_names";
    const p50 = quantileOf(timed, 0.5);
    const p95 = quantileOf(timed, 0.95);
    if (p50 === null) reasons.lat_p50_s = reasons.lat_p95_s = "no_firings";
    const c = conf.get(key(w));
    const judged = c ? c.confirmed + c.refuted : 0;
    let confirmation = null;
    let confirmN = null;
    if (subjectKindOfBody(w.ast_json) !== "window") reasons.confirmation = "not_window_wire";
    else if (!judged) reasons.confirmation = "no_confirmations";
    else {
      confirmation = Math.round((c.confirmed / judged) * 10000) / 10000;
      confirmN = judged;
    }
    const cal = calibration && calibration[key(w)] ? calibration[key(w)] : null;
    const why = cal && cal.reasons ? cal.reasons : {};
    if (!cal || !finite(cal.budget)) reasons.budget = typeof why.budget === "string" ? why.budget : "no_calibration";
    if (!cal || !finite(cal.placebo)) reasons.placebo = typeof why.placebo === "string" ? why.placebo : "no_calibration";
    if (cal && HOLD_REASONS.includes(cal.delivery)) reasons.delivery = cal.delivery;
    out.push({
      wire_id: w.wire_id, version: w.version, period: "all", firings: fired.length + w.capped, sessions: w.sessions,
      budget: cal && finite(cal.budget) ? cal.budget : null, placebo: cal && finite(cal.placebo) ? cal.placebo : null,
      placebo_n: cal && Number.isInteger(cal.placeboN) ? cal.placeboN : null, confirmation, confirm_n: confirmN,
      lat_p50_s: p50 === null ? null : Math.round(p50), lat_p95_s: p95 === null ? null : Math.round(p95), coverage,
      null_reasons: Object.keys(reasons).length ? JSON.stringify(reasons) : null, updated_at: at,
    });
  }
  return out;
}

export function confirmRowsOf({ carry, hits, session, at }) {
  const from = carry && isDay(carry.from) ? carry.from : null;
  if (!from) return [];
  const bar = scaledInt(EVAL_LIMITS.confirmShare, "ratio");
  const windows = new Map();
  const n = Number.isInteger(carry.n) ? carry.n : 0;
  const cell = (field, i) => (Array.isArray(carry[field]) ? carry[field][i] : undefined);
  for (let i = 0; i < n; i++) {
    const t = cell("t", i);
    const oc = cell("oc", i);
    if (typeof t !== "string" || typeof oc !== "string") continue;
    const oic = cell("oic", i);
    const size = cell("size", i);
    windows.set("c:" + t + ":" + oc, { oic: Number.isInteger(oic) ? oic : null, size: finite(size) && size >= 0 ? Math.round(size) : null });
  }
  const out = [];
  const seen = new Set();
  for (const h of hits) {
    if (!h || typeof h.hit_id !== "string" || seen.has(h.hit_id)) continue;
    if (!(h.session === from || (h.session === session && h.carried === true))) continue;
    seen.add(h.hit_id);
    const w = windows.get(h.subject);
    if (!w) out.push({ hit_id: h.hit_id, status: "unobservable", share: null, n: null, reason: "not_carried", filled_at: at });
    else if (w.oic === null) out.push({ hit_id: h.hit_id, status: "unobservable", share: null, n: w.size, reason: "not_in_largest_changes", filled_at: at });
    else out.push({ hit_id: h.hit_id, status: w.oic >= bar ? "confirmed" : "not_confirmed", share: unscaled(w.oic, "ratio"), n: w.size, reason: null, filled_at: at });
  }
  return out;
}

export function expandRuns(list, length) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const item of list) {
    if (Number.isInteger(item)) {
      if (item >= 0 && item < length) out.push(item);
    } else if (Array.isArray(item) && item.length === 2 && Number.isInteger(item[0]) && Number.isInteger(item[1]) && item[0] <= item[1]) {
      for (let i = Math.max(0, item[0]); i <= Math.min(length - 1, item[1]); i++) out.push(i);
    }
  }
  return out;
}

const descale = (list, unit, length) => {
  const out = new Array(length).fill(null);
  if (!Array.isArray(list)) return out;
  for (let i = 0; i < Math.min(length, list.length); i++) out[i] = Number.isInteger(list[i]) ? unscaled(list[i], unit) : null;
  return out;
};

function decodeMetrics(m) {
  const length = Array.isArray(m.t) ? m.t.length : 0;
  const cols = {};
  const n = {};
  const floored = {};
  const why = {};
  for (const id of Object.keys(m.cols || {})) {
    const metric = METRICS.find((x) => x.id === id);
    if (!metric || metric.subject !== "ticker") continue;
    cols[id] = descale(m.cols[id], metric.unit, length);
    if (metric.kind === "anomaly") {
      n[id] = new Array(length).fill(null);
      const src = (m.n || {})[id];
      if (Array.isArray(src)) for (let i = 0; i < Math.min(length, src.length); i++) n[id][i] = Number.isInteger(src[i]) ? src[i] : null;
      floored[id] = new Array(length).fill(0);
      for (const i of expandRuns((m.f || {})[id], length)) floored[id][i] = 1;
    }
    const w = (m.why || {})[id];
    if (w && typeof w === "object") {
      why[id] = {};
      for (const reason of Object.keys(w)) why[id][reason] = expandRuns(w[reason], length);
    }
  }
  return { length, cols, n, floored, why };
}

function decodeSectors(m) {
  const s = m.sectors;
  if (!s || !Array.isArray(s.names) || !s.names.length) return null;
  const length = s.names.length;
  const out = { names: s.names, cols: {}, n: {}, floored: {}, why: {} };
  for (const id of Object.keys(s.cols || {})) {
    const metric = METRICS.find((x) => x.id === id);
    if (!metric || metric.subject !== "sector") continue;
    out.cols[id] = descale(s.cols[id], metric.unit, length);
    if (metric.kind === "anomaly") {
      out.n[id] = new Array(length).fill(null);
      const src = (s.n || {})[id];
      if (Array.isArray(src)) for (let i = 0; i < Math.min(length, src.length); i++) out.n[id][i] = Number.isInteger(src[i]) ? src[i] : null;
      out.floored[id] = new Array(length).fill(0);
      for (const i of expandRuns((s.f || {})[id], length)) out.floored[id][i] = 1;
    }
    const w = (s.why || {})[id];
    if (w && typeof w === "object") {
      out.why[id] = {};
      for (const reason of Object.keys(w)) out.why[id][reason] = expandRuns(w[reason], length);
    }
  }
  return out;
}

export function stampOf(v) {
  if (finite(v) && v > 0) return v;
  if (typeof v === "string") {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

export function otmPct(cp, k, px) {
  if (!finite(k) || !finite(px) || !(px > 0) || !(k > 0)) return null;
  if (cp === "C") return ((k - px) / px) * 100;
  if (cp === "P") return ((px - k) / px) * 100;
  return null;
}

export function windowOf(row, day) {
  if (!row || typeof row.t !== "string" || typeof row.oc !== "string") return null;
  const cols = {};
  if (finite(row.prem)) cols["contract.premium"] = row.prem;
  if (isDay(row.exp) && isDay(day)) {
    const d = daysBetween(day, row.exp);
    if (d >= 0) cols["contract.dte"] = d;
  }
  const otm = otmPct(row.cp, row.k, row.px);
  if (otm !== null) cols["contract.otm_pct"] = otm;
  if (finite(row.voi)) cols["contract.vol_oi"] = row.voi;
  return { symbol: row.t, occ: row.oc, spanStart: stampOf(row.spanStart), cols };
}

export function nightlyWindows(flowalerts, carry, session) {
  const out = [];
  const rows = flowalerts && Array.isArray(flowalerts.rows) ? flowalerts.rows : [];
  const day = isDay(flowalerts && flowalerts.day) ? flowalerts.day : isDay(flowalerts && flowalerts.sessionDate) ? flowalerts.sessionDate : session;
  for (const row of rows) {
    const w = windowOf(row, day);
    if (w) out.push(w);
  }
  const n = carry && Number.isInteger(carry.n) ? carry.n : 0;
  const from = carry && isDay(carry.from) ? carry.from : null;
  for (let i = 0; i < n && from; i++) {
    const at = (f) => (Array.isArray(carry[f]) ? carry[f][i] : undefined);
    const t = at("t");
    const oc = at("oc");
    const oic = Array.isArray(carry.oic) ? carry.oic[i] : null;
    if (typeof t !== "string" || typeof oc !== "string") continue;
    const cols = {};
    if (finite(at("prem"))) cols["contract.premium"] = at("prem");
    if (finite(at("voi"))) cols["contract.vol_oi"] = at("voi");
    const w = { symbol: t, occ: oc, spanStart: stampOf(at("spanStart")), cols, why: {} };
    if (Number.isInteger(oic)) cols["contract.oi_confirm"] = unscaled(oic, "ratio");
    else w.why["contract.oi_confirm"] = "unobservable";
    out.push(w);
  }
  return out;
}

export function nightlySnapshot({ session, now, metrics, flowalerts }) {
  const fresh = metrics && Array.isArray(metrics.t) && isDay(metrics.sessionDate);
  const m = fresh ? decodeMetrics(metrics) : { length: 0, cols: {}, n: {}, floored: {}, why: {} };
  const sources = {};
  if (fresh) {
    const at = { session: metrics.sessionDate, asOf: Date.parse(metrics.generatedAt) || now };
    for (const key of ["hist", "universe", "card-x", "card", "ff-carry"]) sources[key] = at;
  }
  const alertsDay = flowalerts && (isDay(flowalerts.day) ? flowalerts.day : isDay(flowalerts.sessionDate) ? flowalerts.sessionDate : null);
  if (alertsDay) sources.flowalerts = { session: alertsDay, asOf: Date.parse(flowalerts.readAt || flowalerts.generatedAt) || now };
  const carry = fresh && metrics.windows && metrics.windows.carry ? metrics.windows.carry : null;
  const sectorIndex = fresh && Array.isArray(metrics.sectors && metrics.sectors.names) ? metrics.sectors : null;
  const sector = fresh
    ? metrics.t.map((_, i) => {
      const k = sectorIndex && Array.isArray(sectorIndex.of) ? sectorIndex.of[i] : null;
      return Number.isInteger(k) ? sectorIndex.names[k] : null;
    })
    : [];
  return {
    v: 1, kind: "nightly", session, asOf: undefined, now, look: 0, evaluator: "nightly", evaluatorVersion: ENGINE_VERSION,
    sources, symbols: fresh ? metrics.t : [], sector, cols: m.cols, n: m.n, floored: m.floored, why: m.why,
    windows: nightlyWindows(flowalerts, carry, session), sectors: fresh ? decodeSectors(metrics) : null, truncated: {}, carry,
  };
}

export function liveSnapshot({ session, now, alerts, look = 0 }) {
  const rows = alerts && Array.isArray(alerts.rows) ? alerts.rows : [];
  const day = alerts && isDay(alerts.day) ? alerts.day : null;
  const readAt = alerts ? Date.parse(alerts.readAt || alerts.generatedAt) : NaN;
  const windows = [];
  for (const row of rows) {
    const w = windowOf(row, day || session);
    if (w) windows.push(w);
  }
  const sources = {};
  if (day && Number.isFinite(readAt)) sources["live:alerts"] = { session: day, asOf: readAt, tier: alerts.tier === 1 ? 1 : 2 };
  return {
    v: 1, kind: "live", session, asOf: Number.isFinite(readAt) ? readAt : now, now, look, evaluator: "live", evaluatorVersion: ENGINE_VERSION,
    sources, symbols: [], sector: [], cols: {}, n: {}, floored: {}, why: {}, windows, sectors: null,
    truncated: rows.length >= EVAL_LIMITS.liveRows ? { "live:alerts": true } : {},
  };
}

export function resolveSwitch(wire, rows) {
  const rank = { on: 0, hold: 1, off: 2 };
  let state = "on";
  for (const r of rows || []) {
    const hit = r.scope === "evaluator" || (r.scope === "template" && r.target === wire.template) || (r.scope === "wire" && r.target === wire.id)
      || (r.scope === "member" && wire.memberId && r.target === wire.memberId) || (r.scope === "house" && wire.layer === "house" && (r.target === wire.id || r.target === "*"));
    if (hit && rank[r.state] > rank[state]) state = r.state;
  }
  return state;
}

export function compileRows(rows, switchRows) {
  const out = [];
  for (const r of rows) {
    const body = parseJson(r.ast_json);
    if (!body) continue;
    const spec = {
      id: r.id, layer: "member", memberId: r.member_id, version: r.version, body, title: r.title, sentence: r.sentence, effectiveSession: r.effective_session, status: "armed",
    };
    try {
      const wire = compileWire({ ...spec, switch: resolveSwitch({ id: r.id, memberId: r.member_id, layer: "member", template: r.template }, switchRows) });
      out.push(wire);
    } catch {
      out.push(null);
    }
  }
  return out.filter(Boolean);
}

export function compileHouseSet(switchRows, holds = null) {
  return HOUSE_WIRES.map((entry) => {
    const state = resolveSwitch({ id: entry.id, layer: "house", template: entry.template }, switchRows);
    const held = holds instanceof Map && holds.has(entry.id + "@" + entry.version);
    return compileHouse(entry, { switch: state === "on" && held ? "hold" : state });
  });
}

export function calibrationView(payload, session) {
  const none = (status, sessionDate = null) => Object.freeze({ status, wires: null, sessionDate });
  if (!payload || typeof payload !== "object" || payload.v !== 1 || !isDay(payload.sessionDate) || !payload.wires || typeof payload.wires !== "object") return none("missing");
  if (payload.registryVersion !== REGISTRY_VERSION) return none("registry", payload.sessionDate);
  const age = sessionsBetween(payload.sessionDate, session);
  if (age === null || age < 0 || age > EVAL_LIMITS.calibrationMaxAge) return none("stale", payload.sessionDate);
  return Object.freeze({ status: "ok", wires: payload.wires, sessionDate: payload.sessionDate });
}

export function familySize(wire, snapshot) {
  if (wire.subjectKind === "s") return snapshot.sectors && Array.isArray(snapshot.sectors.names) ? snapshot.sectors.names.length : 0;
  return Array.isArray(snapshot.symbols) ? snapshot.symbols.length : 0;
}

export function nullPerNight(wire, size) {
  if (wire.control !== "bh" || wire.pThr === null || !Number.isInteger(size) || size < 1) return null;
  return expectedHitsPerNight(size, wire.pThr, wire.q);
}

const perWeek = (perNight) => Number((SESSIONS_PER_WEEK * perNight).toFixed(4));

export function calibrationFor(wire, view, size) {
  const found = view && view.status === "ok" ? view.wires[wire.id + "@" + wire.version] : null;
  const entry = found && typeof found === "object" ? found : null;
  const measured = entry !== null && entry.status === "ok" && finite(entry.rate) && Number.isInteger(entry.nights) && entry.nights > 0;
  const perNight = nullPerNight(wire, size);
  const out = { budget: null, placebo: null, placeboN: null, reasons: {}, verdict: null };
  if (wire.control !== "bh") out.reasons.budget = "fact_wire";
  else if (measured && finite(entry.budget)) out.budget = entry.budget;
  else if (perNight !== null) out.budget = perWeek(perNight);
  if (measured) {
    out.placebo = entry.rate;
    out.placeboN = entry.nights;
    if (wire.control === "bh") out.verdict = entry.verdict === "inside" ? "inside" : "outside";
  } else out.reasons.placebo = entry === null ? "no_calibration" : entry.status === "no_history" ? "no_history" : "few_nights";
  return out;
}

export function holdFor(wire, calibration, record, size) {
  if (wire.layer !== "house" || wire.control !== "bh") return null;
  if (calibration.verdict === "inside") return null;
  if (calibration.verdict === "outside") return "calibration_outside";
  const perNight = nullPerNight(wire, size);
  const own = record && record.wire_id === wire.id && record.version === wire.version ? record : null;
  if (perNight === null || !own || !Number.isInteger(own.sessions) || own.sessions < EVAL_LIMITS.recordMinSessions || !Number.isInteger(own.firings)) return "calibration_warming";
  return calibrationVerdict({ mu0: perNight * own.sessions, placebo: own.firings }, EVAL_LIMITS.calibrationAlpha).suspended ? "record_outside" : null;
}

export function houseCalibration({ payload, session, snapshot, records }) {
  const view = calibrationView(payload, session);
  const byWire = new Map((records || []).map((r) => [r.wire_id + "@" + r.version, r]));
  const holds = new Map();
  const calibration = {};
  for (const entry of HOUSE_WIRES) {
    const wire = compileHouse(entry);
    const key = wire.id + "@" + wire.version;
    const size = familySize(wire, snapshot);
    const cal = calibrationFor(wire, view, size);
    const hold = holdFor(wire, cal, byWire.get(key) || null, size);
    if (hold) holds.set(key, hold);
    calibration[key] = { budget: cal.budget, placebo: cal.placebo, placeboN: cal.placeboN, reasons: cal.reasons, delivery: hold };
  }
  return { status: view.status, holds, calibration };
}

export function capUsedOf(rows) {
  const wire = new Map();
  const member = new Map();
  for (const r of rows) {
    wire.set(r.wire_id, (wire.get(r.wire_id) || 0) + 1);
    if (r.member_id) member.set(r.member_id, (member.get(r.member_id) || 0) + 1);
  }
  return { wire, member, global: rows.length };
}

export function firstLooksOf(rows) {
  const m = new Map();
  for (const r of rows) if (isDay(r.session)) m.set(r.wire_id + "@" + r.version, r.session);
  return m;
}

export function settleHits(result, written, wires) {
  const layer = new Map(wires.map((w) => [w.id, w]));
  const wrote = new Map();
  const kept = new Map();
  result.hits.forEach((h, i) => {
    kept.set(h.wire_id, (kept.get(h.wire_id) || 0) + 1);
    if (written[i]) wrote.set(h.wire_id, (wrote.get(h.wire_id) || 0) + 1);
  });
  return result.receipts.map((r) => {
    const k = kept.get(r.wire_id) || 0;
    if (!k || r.version !== (layer.get(r.wire_id) || {}).version) return r;
    const w = wrote.get(r.wire_id) || 0;
    return { ...r, hits: w, hits_capped: r.hits_capped + (k - w) };
  });
}

export function hitRows(result, wires) {
  const by = new Map(wires.map((w) => [w.id, w]));
  return result.hits.map((h) => {
    const wire = by.get(h.wire_id);
    return { ...h, layer: wire.layer, cadence: wire.cadence };
  });
}

export function createEvaluator({ store, flowsStore, now = Date.now, mode = (env) => env.FF_MODE, keys = {} }) {
  const modeOf = (env) => {
    const m = mode(env);
    return m === SWITCHES.master.on ? "on" : m === SWITCHES.master.shadow ? "shadow" : "off";
  };

  async function ensureHouse(env, at) {
    const D1 = env.DB;
    const statements = [];
    for (const entry of HOUSE_WIRES) {
      const { wire, version } = houseRows(entry, at);
      statements.push(D1.prepare(EVAL_SQL.houseWire).bind(wire.id, wire.title, wire.status_at, wire.current_version, wire.created_at));
      statements.push(D1.prepare(EVAL_SQL.houseVersion).bind(
        version.wire_id, version.version, version.template, version.cadence, version.scope_kind, version.control, version.clause_hash, version.ast_json, version.ast_hash,
        version.sentence, version.registry_version, version.effective_session, version.created_at,
      ));
      statements.push(D1.prepare(EVAL_SQL.houseAdvance).bind(wire.id, wire.current_version, at));
    }
    if (statements.length) await D1.batch(statements);
  }

  async function context(env, cadence, session) {
    const D1 = env.DB;
    const [armed, states, hits, looks, members] = await D1.batch([
      D1.prepare(EVAL_SQL.armed).bind(cadence),
      D1.prepare(EVAL_SQL.states).bind(cadence),
      D1.prepare(EVAL_SQL.hits).bind(session, cadence, hitTails().house, hitTails().member),
      D1.prepare(EVAL_SQL.firstLooks).bind(cadence),
      D1.prepare(EVAL_SQL.memberSwitches),
    ]);
    const sw = await store.switches(env);
    return { armed: rowsOf(armed), states: rowsOf(states), hits: rowsOf(hits), looks: rowsOf(looks), switches: { ...sw, rows: [...sw.rows, ...rowsOf(members)] } };
  }

  async function settle(env, { session, snapshot, result, at, run }) {
    const D1 = env.DB;
    const carry = snapshot.carry || null;
    const fence = { id: run.id, token: run.token };
    const out = { confirms: 0, records: 0 };
    if (carry && isDay(carry.from)) {
      const tails = hitTails(EVAL_LIMITS.confirmTailSessions);
      const prior = rowsOf(await D1.prepare(EVAL_SQL.windowHits).bind(carry.from, tails.house, tails.member).all());
      const tonight = result.hits.filter((h) => typeof h.evidence_json === "string" && h.evidence_json.includes("\"contract.oi_confirm\""))
        .map((h) => ({ hit_id: h.hit_id, subject: h.subject, session: h.session, carried: true }));
      const rows = confirmRowsOf({ carry, hits: [...prior, ...tonight], session, at });
      if (rows.length) out.confirms = (await store.writeConfirms(env, rows, fence)) || 0;
    }
    const [wires, hits, confirms] = await D1.batch([D1.prepare(EVAL_SQL.recordReceipts), D1.prepare(EVAL_SQL.recordHits), D1.prepare(EVAL_SQL.recordConfirms)]);
    const records = recordsOf({ wires: rowsOf(wires), hits: rowsOf(hits), confirms: rowsOf(confirms), calibration: snapshot.calibration || null, at });
    if (records.length) out.records = (await store.writeRecords(env, records, fence)) || 0;
    return out;
  }

  async function runWith(env, { cadence, session, snapshot, at, run, holds = null }) {
    const ctx = await context(env, cadence, session);
    if (ctx.switches.unreadable) return { status: "off", reason: "switches_unreadable" };
    const evalSwitch = resolveSwitch({ id: "-", layer: "house", template: "-" }, ctx.switches.rows.filter((r) => r.scope === "evaluator"));
    if (evalSwitch === "off") return { status: "off", reason: "switch_off" };
    const wires = [...compileRows(ctx.armed, ctx.switches.rows), ...compileHouseSet(ctx.switches.rows, holds)];
    const wireIds = new Set(wires.map((w) => w.id));
    const state = ctx.states.filter((s) => wireIds.has(s.wire_id));
    const existingKeys = new Set(ctx.hits.map((h) => h.wire_id + "|" + h.dedupe_key));
    const out = evaluateSafe(snapshot, wires, {
      state, existingKeys, firstLook: firstLooksOf(ctx.looks), capUsed: capUsedOf(ctx.hits), mode: modeOf(env) === "shadow" || evalSwitch === "hold" ? "shadow" : "on",
    });
    if (!out.ok) return { status: "failed", error: out.error };
    const result = out.result;
    const fence = run ? { id: run.id, token: run.token } : null;
    const rows = hitRows(result, wires);
    const written = rows.length ? await store.writeHits(env, rows, { run: fence }) : [];
    const changes = [...result.state.upserts, ...result.state.deletes.map((d) => ({ ...d, drop: true }))];
    if (changes.length) await store.writeStates(env, changes, fence);
    const receipts = settleHits(result, written, wires).map((r) => ({ ...r, run_id: run ? run.id : null, evaluated_at: r.status === "evaluated" ? at : null, looks_expected: cadence === "nightly" ? 1 : r.looks_expected }));
    const cutoff = cadence === "nightly" ? nightlyFinal(session) : at + DAY_MS;
    if (receipts.length) await store.writeReceipts(env, receipts, { cutoff, fence });
    const settled = run ? await settle(env, { session, snapshot, result, at, run }) : { confirms: 0, records: 0 };
    return {
      status: "done", result, wires: wires.length, hitsWritten: written.filter(Boolean).length, receipts: receipts.length, errors: result.errors, unknown: result.stats.unknown,
      names: snapshot.symbols.length, confirms: settled.confirms, records: settled.records, held: holds ? [...holds.keys()].sort() : [],
    };
  }

  return Object.freeze({
    modeOf,

    async nightly(env, { session, at = now() } = {}) {
      if (modeOf(env) === "off") return { status: "off", reason: "mode_off" };
      if (!isSession(session)) return { status: "refused", reason: "session" };
      if (!env.DB) return { status: "off", reason: "no_store" };
      const id = "nightly:" + session;
      const claim = await store.claimRun(env, { id, kind: "nightly", session, slot: "n", leaseUntil: at + EVAL_LIMITS.leaseMs, now: at, version: EVAL_VERSION, attemptsMax: EVAL_LIMITS.attempts });
      if (!claim || !claim.claimed) return { status: "not_claimed", run: claim ? claim.row : null };
      const run = { id, token: claim.token };
      const meter = meterDb(env.DB);
      const bare = env;
      env = { ...bare, DB: meter.db };
      try {
        await ensureHouse(env, at);
        const stored = await flowsStore.readMany(bare, [PAYLOADS.metrics.key, keys.flowalerts || "flowalerts", PAYLOADS.calibration.key]);
        const pick = (k) => {
          const e = stored.get(k);
          return e && e.payload ? (typeof e.payload === "string" ? parseJson(e.payload) : e.payload) : null;
        };
        const snapshot = nightlySnapshot({ session, now: at, metrics: pick(PAYLOADS.metrics.key), flowalerts: pick(keys.flowalerts || "flowalerts") });
        const records = rowsOf(await env.DB.prepare(EVAL_SQL.houseRecords).bind(...HOUSE_WIRES.map((w) => w.id)).all());
        const house = houseCalibration({ payload: pick(PAYLOADS.calibration.key), session, snapshot, records });
        snapshot.calibration = house.calibration;
        const out = await runWith(env, { cadence: "nightly", session, snapshot, at, run, holds: house.holds });
        if (out.status !== "done") {
          await store.finishRun(bare, id, { token: run.token, error: out.error || out.reason || out.status });
          return out;
        }
        await store.finishRun(bare, id, {
          token: run.token, now: Math.max(at, now()), wires: out.wires, names: out.names, unknown: out.unknown, rowsRead: Math.round(meter.tally.read), rowsWritten: Math.round(meter.tally.written),
        });
        return { ...out, rowsRead: Math.round(meter.tally.read), rowsWritten: Math.round(meter.tally.written) };
      } catch (error) {
        const text = error && error.message ? String(error.message) : String(error);
        await store.finishRun(bare, id, { token: run.token, error: text }).catch(() => null);
        return { status: "failed", error: text.slice(0, 240) };
      }
    },

    async live(env, { at = now(), alerts = null, look = 0, slot = "t0" } = {}) {
      if (modeOf(env) === "off") return { status: "off", reason: "mode_off" };
      if (!env.DB) return { status: "off", reason: "no_store" };
      const session = sessionOf(at);
      if (!session || marketPhase(at) !== "open") return { status: "closed", reason: "market_closed" };
      const source = alerts || (await (async () => {
        const stored = await flowsStore.readMany(env, ["live:alerts"]);
        const e = stored.get("live:alerts");
        return e && e.payload ? (typeof e.payload === "string" ? parseJson(e.payload) : e.payload) : null;
      })());
      const snapshot = liveSnapshot({ session, now: at, alerts: source, look });
      const meter = meterDb(env.DB);
      const bare = env;
      env = { ...bare, DB: meter.db };
      try {
        const out = await runWith(env, { cadence: "live", session, snapshot, at, run: null });
        if (out.status === "done") {
          await store.tickRun(bare, {
            id: "live:" + session, session, slot, slots: null, now: at, finished: Math.max(at, now()), wires: out.wires, names: out.names, hits: out.hitsWritten, unknown: out.unknown,
            rowsRead: Math.round(meter.tally.read), rowsWritten: Math.round(meter.tally.written), version: EVAL_VERSION,
          });
        }
        return out;
      } catch (error) {
        const text = error && error.message ? String(error.message) : String(error);
        await store.tickRun(bare, { id: "live:" + session, session, slot, slots: null, now: at, error: text, wires: 0, names: 0, hits: 0, unknown: 0, rowsRead: 0, rowsWritten: 0, version: EVAL_VERSION }).catch(() => null);
        return { status: "failed", error: text.slice(0, 240) };
      }
    },

    async gap(env, { at = now() } = {}) {
      if (modeOf(env) === "off") return { status: "off", reason: "mode_off" };
      if (!env.DB) return { status: "off", reason: "no_store" };
      const today = sessionOf(at);
      let expected = today && at >= nightlyDeadline(today) ? today : null;
      if (!expected) {
        const anchor = today ? prevSession(today) : (() => {
          const d = new Date(at).toISOString().slice(0, 10);
          return isSession(d) ? d : prevSession(d);
        })();
        expected = anchor && at >= nightlyDeadline(anchor) ? anchor : null;
      }
      if (!expected) return { status: "none", reason: "before_deadline" };
      const run = await store.runRow(env, "nightly:" + expected);
      if (run && run.status === "done") return { status: "none", session: expected, reason: "ran" };
      if (run && run.status === "running" && run.lease_until && run.lease_until > at) return { status: "none", session: expected, reason: "running" };
      const reason = run && run.status === "failed" ? "run_failed" : "run_late";
      const ids = rowsOf(await env.DB.prepare(EVAL_SQL.armedIds).all());
      const house = HOUSE_WIRES.filter((e) => e.effectiveSession <= expected).map((e) => ({ wire_id: e.id, version: e.version }));
      const receipts = [...ids.map((r) => ({ wire_id: r.id, version: r.version })), ...house].map((r) => ({
        ...r, session: expected, status: "not_evaluated", reason, looks: 0, looks_expected: 1, names_evaluated: 0, names_absent: 0, hits: 0, hits_capped: 0, late: 0, evaluated_at: null, run_id: null,
      }));
      if (receipts.length) await store.writeReceipts(env, receipts, { cutoff: nightlyFinal(expected) });
      return { status: "flagged", session: expected, reason, receipts: receipts.length };
    },
  });
}
