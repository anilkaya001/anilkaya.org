import { SESSION_DAYS, sessionIndex } from "./flows-calendar.js";
import { fixedHalfUp, wholePercent } from "./flows-display-round.js";
import { easternDay, sessionClose } from "./flows-freshness.js";
import { spearman, wilson } from "./flows-stats.js";

export const TIDE_DAILY_VERSION = 1;

export const TIDE_DAILY_KEY = "tide-daily";

export const TIDE_DAYS = 252;

export const TIDE_READS_MAX = 260;

export const TIDE_TRIES_MAX = 3;

export const TIDE_CLOSE_SLACK_MIN = 10;

export const TIDE_FOLLOW_MIN_DAYS = 20;

export const TIDE_RECENT_DAYS = 63;

export const TIDE_INDEX_MIN_SHARE = 0.9;

export const TIDE_BUDGET_BYTES = 32 * 1024;

export const TIDE_Z = 1.96;

export const TIDE_RANK_VAR = 1.06;

export const TIDE_COLS = Object.freeze(["d", "netCall", "netPut", "net", "close", "open"]);

export const TIDE_INDEXES = Object.freeze([
  Object.freeze({ symbol: "NDX", label: "Nasdaq-100", said: "the Nasdaq-100" }),
  Object.freeze({ symbol: "QQQ", label: "QQQ (Nasdaq-100 fund)", said: "QQQ" }),
]);

export const TIDE_WHY = Object.freeze(["empty", "other", "unshaped", "partial"]);

export const TIDE_RULE = "A day is the feed's last reading of that date, in dollars. Net is net calls less net puts. " +
  "Same direction compares its sign with the index's move from open to close.";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const fin = (v) => typeof v === "number" && Number.isFinite(v);

export function figure(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const text = v.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

const rounded = (v, dp) => {
  const n = Number(fixedHalfUp(Math.abs(v), dp));
  return v < 0 && n !== 0 ? -n : n;
};

const r2 = (v) => rounded(v, 2);

const r4 = (v) => rounded(v, 4);

export function windowDays(sessionDate, n = TIDE_DAYS) {
  const at = sessionIndex(sessionDate);
  if (at === null || !(n >= 1)) return [];
  return SESSION_DAYS.slice(Math.max(0, at - n + 1), at + 1);
}

export function previousDay(day) {
  const at = sessionIndex(day);
  return at === null || at === 0 ? null : SESSION_DAYS[at - 1];
}

export function dayReading(rows, day, { slackMin = TIDE_CLOSE_SLACK_MIN } = {}) {
  const list = Array.isArray(rows) ? rows.filter(isObj) : [];
  if (!DAY_RE.test(String(day)) || sessionIndex(day) === null) return { ok: false, why: "other", n: 0 };
  if (!list.length) return { ok: false, why: "empty", n: 0 };
  let last = null, ofDay = 0;
  for (const row of list) {
    const at = typeof row.timestamp === "string" ? Date.parse(row.timestamp) : NaN;
    if (!Number.isFinite(at) || easternDay(at) !== day) continue;
    ofDay++;
    const netCall = figure(row.net_call_premium), netPut = figure(row.net_put_premium);
    if (netCall === null || netPut === null) continue;
    if (last === null || at >= last.at) last = { at, netCall, netPut };
  }
  if (ofDay === 0) return { ok: false, why: "other", n: 0 };
  if (last === null) return { ok: false, why: "unshaped", n: ofDay };
  if (last.at < sessionClose(day) - slackMin * 60000) return { ok: false, why: "partial", n: ofDay, at: last.at };
  const netCall = rounded(last.netCall, 0), netPut = rounded(last.netPut, 0);
  if (!Number.isSafeInteger(netCall) || !Number.isSafeInteger(netPut)) return { ok: false, why: "unshaped", n: ofDay };
  return { ok: true, netCall, netPut, net: netCall - netPut, at: last.at, n: ofDay };
}

export function heldDays(payload, window) {
  const held = new Map();
  if (!isObj(payload) || payload.v !== TIDE_DAILY_VERSION || !Array.isArray(payload.cols) || !Array.isArray(payload.days)) return held;
  const at = (name) => payload.cols.indexOf(name);
  const d = at("d"), c = at("netCall"), p = at("netPut");
  if (d < 0 || c < 0 || p < 0) return held;
  const wanted = new Set(window);
  for (const row of payload.days) {
    if (!Array.isArray(row)) continue;
    const day = row[d], netCall = row[c], netPut = row[p];
    if (!wanted.has(day) || !Number.isSafeInteger(netCall) || !Number.isSafeInteger(netPut)) continue;
    held.set(day, { netCall, netPut });
  }
  return held;
}

export function triesOf(payload, window, held) {
  const out = {};
  if (!isObj(payload) || !isObj(payload.tries)) return out;
  const wanted = new Set(window);
  for (const [day, n] of Object.entries(payload.tries)) {
    if (wanted.has(day) && !held.has(day) && Number.isInteger(n) && n > 0) out[day] = n;
  }
  return out;
}

export function planReads({ window, held, tries = {}, cap = TIDE_READS_MAX, triesMax = TIDE_TRIES_MAX } = {}) {
  const ask = [];
  let waiting = 0, given = 0;
  for (let i = window.length - 1; i >= 0; i--) {
    const day = window[i];
    if (held.has(day)) continue;
    if ((tries[day] || 0) >= triesMax) { given++; continue; }
    if (ask.length < Math.max(0, cap)) ask.push(day);
    else waiting++;
  }
  return { ask, waiting, given };
}

export function indexMap(bars) {
  const out = new Map();
  for (const bar of Array.isArray(bars) ? bars : []) {
    if (!isObj(bar) || !DAY_RE.test(String(bar.d)) || !fin(bar.c) || !(bar.c > 0)) continue;
    out.set(bar.d, { c: bar.c, o: fin(bar.o) && bar.o > 0 ? bar.o : null });
  }
  return out;
}

export function chooseIndex(series, days, minShare = TIDE_INDEX_MIN_SHARE) {
  const list = (Array.isArray(series) ? series : []).filter((s) => isObj(s) && s.map instanceof Map && s.map.size > 0);
  if (!list.length) return null;
  const scored = list.map((s, order) => {
    let covered = 0;
    for (const day of days) if (s.map.has(day)) covered++;
    return { symbol: s.symbol, label: s.label, said: s.said, map: s.map, covered, share: days.length ? covered / days.length : 0, order };
  });
  const enough = scored.find((s) => s.share >= minShare);
  if (enough) return enough;
  const best = scored.slice().sort((a, b) => b.covered - a.covered || a.order - b.order)[0];
  return best.covered > 0 ? best : null;
}

export function priorIndex(payload) {
  if (!isObj(payload) || payload.v !== TIDE_DAILY_VERSION || !isObj(payload.index) || !Array.isArray(payload.cols) || !Array.isArray(payload.days)) return null;
  const known = TIDE_INDEXES.find((i) => i.symbol === payload.index.symbol);
  const d = payload.cols.indexOf("d"), c = payload.cols.indexOf("close"), o = payload.cols.indexOf("open");
  if (!known || d < 0 || c < 0) return null;
  const map = new Map();
  for (const row of payload.days) {
    if (!Array.isArray(row) || !DAY_RE.test(String(row[d])) || !fin(row[c]) || !(row[c] > 0)) continue;
    map.set(row[d], { c: row[c], o: o >= 0 && fin(row[o]) && row[o] > 0 ? row[o] : null });
  }
  return map.size ? { symbol: known.symbol, label: known.label, said: known.said, map } : null;
}

export function covered(index, days) {
  if (!index) return 0;
  let n = 0;
  for (const day of days) if (index.map.has(day)) n++;
  return n;
}

const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

function measure(pairs, minDays, z) {
  let k = 0, n = 0;
  for (const [x, y] of pairs) {
    if (sign(x) === 0 || sign(y) === 0) continue;
    n++;
    if (sign(x) === sign(y)) k++;
  }
  let sameSign = null;
  if (n >= minDays) {
    const band = wilson(k / n, n, { z });
    sameSign = { k, n, share: r4(k / n), lo: r4(band[0]), hi: r4(band[1]) };
  }
  let corr = null;
  if (pairs.length >= minDays) {
    const r = spearman(pairs.map((p) => p[0]), pairs.map((p) => p[1]), { min: minDays });
    if (r !== null) {
      const held = Math.max(-0.999999, Math.min(0.999999, r));
      const se = Math.sqrt(TIDE_RANK_VAR / (pairs.length - 3));
      const mid = Math.atanh(held);
      corr = { r: r4(r), n: pairs.length, lo: r4(Math.tanh(mid - z * se)), hi: r4(Math.tanh(mid + z * se)) };
    }
  }
  return { n: pairs.length, sameSign, corr };
}

export function followOf(rows, basis, { minDays = TIDE_FOLLOW_MIN_DAYS, recentDays = TIDE_RECENT_DAYS, z = TIDE_Z } = {}) {
  const move = (row) => {
    const from = basis === "day" ? row.prev : row.open;
    return fin(row.close) && row.close > 0 && fin(from) && from > 0 ? Math.log(row.close / from) : null;
  };
  const pairsOf = (list) => {
    const out = [];
    for (const row of list) {
      const y = move(row);
      if (fin(row.net) && y !== null) out.push([row.net, y]);
    }
    return out;
  };
  const whole = measure(pairsOf(rows), minDays, z);
  const recent = measure(pairsOf(rows.slice(-recentDays)), minDays, z);
  return { basis, n: whole.n, sameSign: whole.sameSign, corr: whole.corr, recent: { days: recentDays, n: recent.n, sameSign: recent.sameSign, corr: recent.corr } };
}

export function buildTideDaily({ at, session, window, held, index = null, tries = {}, read = 0, fixture = false, budgetBytes = TIDE_BUDGET_BYTES } = {}) {
  if (!DAY_RE.test(String(session)) || !Array.isArray(window) || !(held instanceof Map)) return { ok: false, why: "input" };
  const days = [], rows = [];
  let closes = 0;
  for (const day of window) {
    const got = held.get(day);
    if (!got) continue;
    const bar = index ? index.map.get(day) : null;
    const before = index ? index.map.get(previousDay(day)) : null;
    const close = bar ? r2(bar.c) : null, open = bar && bar.o !== null ? r2(bar.o) : null;
    if (close !== null) closes++;
    days.push([day, got.netCall, got.netPut, got.netCall - got.netPut, close, open]);
    rows.push({ net: got.netCall - got.netPut, close: bar ? bar.c : null, open: bar ? bar.o : null, prev: before ? before.c : null });
  }
  if (!days.length) return { ok: false, why: "empty" };
  const kept = {};
  for (const day of Object.keys(tries).sort()) if (window.includes(day) && !held.has(day) && tries[day] > 0) kept[day] = tries[day];
  const payload = {
    v: TIDE_DAILY_VERSION,
    status: "ok",
    generatedAt: new Date(at).toISOString(),
    sessionDate: session,
    index: index && closes > 0 ? { symbol: index.symbol, label: index.label } : null,
    cols: TIDE_COLS.slice(),
    days,
    follow: said(followOf(rows, "session"), index),
    followDay: said(followOf(rows, "day"), index),
    counts: { window: window.length, held: days.length, absent: window.length - days.length, closes, read },
    tries: kept,
    rule: TIDE_RULE,
  };
  if (fixture) payload.fixture = true;
  const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (bytes > budgetBytes) return { ok: false, why: "budget", bytes };
  return { ok: true, payload, bytes };
}

export function tideProblems(payload) {
  const out = [];
  if (!isObj(payload)) return ["not an object"];
  if (payload.v !== TIDE_DAILY_VERSION) out.push("v");
  if (!Array.isArray(payload.cols) || payload.cols.length !== TIDE_COLS.length || payload.cols.some((c, i) => c !== TIDE_COLS[i])) out.push("cols");
  if (!Array.isArray(payload.days) || !payload.days.length || payload.days.length > TIDE_DAYS) return out.concat("days");
  let before = "";
  for (const row of payload.days) {
    if (!Array.isArray(row) || row.length !== TIDE_COLS.length) { out.push("row"); break; }
    const [day, netCall, netPut, net, close, open] = row;
    if (typeof day !== "string" || !DAY_RE.test(day) || sessionIndex(day) === null || day <= before) { out.push("day"); break; }
    before = day;
    if (!Number.isSafeInteger(netCall) || !Number.isSafeInteger(netPut) || net !== netCall - netPut) { out.push("net"); break; }
    if (close !== null && !(fin(close) && close > 0)) { out.push("close"); break; }
    if (open !== null && !(fin(open) && open > 0)) { out.push("open"); break; }
    if (close === null && open !== null) { out.push("open"); break; }
  }
  if (typeof payload.sessionDate === "string" && before > payload.sessionDate) out.push("ahead");
  if (payload.index !== null && !(isObj(payload.index) && TIDE_INDEXES.some((i) => i.symbol === payload.index.symbol && i.label === payload.index.label))) out.push("index");
  if (payload.index === null && payload.days.some((row) => Array.isArray(row) && row[4] !== null)) out.push("index");
  return out;
}

export function followSaid(follow, name) {
  if (!isObj(follow) || !isObj(follow.sameSign) || typeof name !== "string" || !name) return null;
  const s = follow.sameSign;
  return `Same direction as ${name} on ${s.k} of ${s.n} days (${wholePercent(s.share)}%, ${wholePercent(s.lo)} to ${wholePercent(s.hi)})`;
}

function said(follow, index) {
  return { ...follow, said: followSaid(follow, index ? index.said : null) };
}
