import { FLAGS, classifyPrint, num } from "./flows-tape-stats.js";
import { centsOf } from "./flows-sides.js";
import { easternDay, phaseAt } from "./flows-freshness.js";
import { sessionsBetween } from "./flows-calendar.js";
import { allTickers } from "./flows-floor-funds.js";
import { multiplierOf, notionalAgrees } from "./flows-rt-prints.js";
import { fixedHalfUp } from "./flows-display-round.js";
import { RELATIONS_VERSION } from "./flows-relations.js";

export const FALL_VERSION = 1;

export const FALL_RULE = Object.freeze({
  name: "fall-v1",
  premiumMinCents: 2500000,
  tenorMin: 1,
  tenorMax: 60,
  openSat: 8,
  crowdSat: 16,
  leverFloor: 5,
  leverSat: 100,
  reachFloor: 1e-8,
  reachSat: 1e-4,
  weights: Object.freeze({ open: 0.3, lever: 0.25, urge: 0.15, reach: 0.2, crowd: 0.1 }),
  urge: Object.freeze({ A: 0.6, a: 0.3, sweep: 0.4 }),
  flagAt: 55,
  strongAt: 70,
  clusterStep: 4,
  newsBeforeMs: 2 * 60 * 60 * 1000,
});

export const FALL_LIMITS = Object.freeze({
  rowsMax: 500,
  seenMax: 6000,
  clustersMax: 3000,
  clustersSent: 40,
  alertsSent: 60,
  newsNames: 1500,
  newsPerName: 20,
  headlineMax: 140,
  pendingMax: 400,
});

export const FALL_STORE = Object.freeze({ prefix: "fall:", news: "fall:news:", index: "fall:sessions", keep: 5, saveMs: 60000, strikesKept: 64 });

export const FALL_HEARD = Object.freeze({ v: 1, intervals: 48, keep: 3000 });

export const FALL_KEEP = Object.freeze({
  topics: Object.freeze(["wf", "nw"]),
  ms: 12 * 60 * 1000,
  maxMs: 35 * 60 * 1000,
  early: Object.freeze({ topics: Object.freeze(["wf"]), ms: 32 * 60 * 1000, marginMs: 30 * 60 * 1000 }),
});

export const FALL_SWITCH = "FLOWS_FALL";

export const FALL_WATCH_SWITCH = "FLOWS_FALL_WATCH";

const word = (v) => String(v ?? "").trim().toLowerCase();

export function fallMode(env) {
  const v = word(env && env[FALL_SWITCH]);
  return v === "on" ? "on" : v === "off" ? "off" : "owner";
}

export const fallOpen = (env, owner) => {
  const m = fallMode(env);
  return m === "on" || (m === "owner" && owner === true);
};

export const fallWatch = (env) => (word(env && env[FALL_WATCH_SWITCH]) === "always" ? "always" : "readers");

export function fallRegular(at, clock = null) {
  const p = phaseAt(at, clock);
  return !!p && p.trading === true && p.phase === "rth";
}

export function fallEarly(at, clock = null) {
  const p = phaseAt(at, clock);
  return !!p && p.trading === true && p.phase === "pre" && Number.isFinite(p.open) && Number(at) >= p.open - FALL_RULE.newsBeforeMs - FALL_KEEP.early.marginMs;
}

export function fallKeepOf(env, at, clock = null) {
  if (fallMode(env) === "off" || fallWatch(env) !== "always") return null;
  if (fallRegular(at, clock)) return { topics: FALL_KEEP.topics, ms: FALL_KEEP.ms, early: false };
  if (fallEarly(at, clock)) return { topics: FALL_KEEP.early.topics, ms: FALL_KEEP.early.ms, early: true };
  return null;
}

export const fallKeepDue = (env, at, clock = null) => fallKeepOf(env, at, clock) !== null;

export const FALL_COMPONENTS = Object.freeze(["open", "lever", "urge", "reach", "crowd"]);

export const FALL_FUNNEL = Object.freeze([
  "unshaped", "other-day", "leg", "adjusted", "extended", "fund", "small",
  "not-bought", "not-otm", "tenor", "seasoned", "report", "duplicate", "pass",
]);

export const FALL_LEVELS = Object.freeze(["watch", "flag", "strong"]);

export const FALL_FUND_TAGS = Object.freeze(["etf", "index", "volatility"]);

export const FALL_CROSS_FLAG = "cross_trade";

export const FALL_MARKET = Object.freeze({ t: "SPY", freshMs: 60000 });

const FUNDS = new Set(allTickers());

const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const DAY_MS = 86400000;

const upper = (v) => (typeof v === "string" ? v.trim().toUpperCase() : "");

const words = (v) => {
  if (Array.isArray(v)) return v.flatMap(words);
  if (typeof v !== "string") return [];
  return v.toLowerCase().split(/[^a-z0-9_]+/).filter(Boolean);
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const wholeOrNull = (v) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
};

export function realDay(text) {
  if (typeof text !== "string" || !DAY_RE.test(text)) return false;
  const d = new Date(text + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

export function daysTo(day, expiry) {
  if (!realDay(day) || !realDay(expiry)) return null;
  return Math.round((Date.parse(expiry + "T00:00:00Z") - Date.parse(day + "T00:00:00Z")) / DAY_MS);
}

export function fallPrintOf(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const t = upper(payload.underlying_symbol);
  if (!TICKER_RE.test(t)) return null;
  const c = classifyPrint(payload);
  if (c.id === null || c.at === null || !(c.at > 0)) return null;
  const cv = centsOf(payload.premium);
  if (cv === null || !Number.isSafeInteger(cv.cents) || cv.cents <= 0) return null;
  const right = payload.option_type === "call" ? "c" : payload.option_type === "put" ? "p" : null;
  if (right === null) return null;
  const strike = num(payload.strike);
  if (strike === null || !(strike > 0)) return null;
  const expiry = typeof payload.expiry === "string" ? payload.expiry.trim() : "";
  if (!realDay(expiry)) return null;
  const size = wholeOrNull(payload.size);
  if (size === null || size === 0) return null;
  const price = num(payload.price);
  if (price === null || !(price > 0)) return null;
  const spot = num(payload.underlying_price);
  const iv = num(payload.implied_volatility);
  const delta = num(payload.delta);
  return {
    id: String(c.id),
    t,
    at: c.at,
    r: right,
    k: strike,
    e: expiry,
    size,
    price,
    cents: cv.cents,
    oi: wholeOrNull(payload.open_interest),
    vol: wholeOrNull(payload.volume),
    spot: spot !== null && spot > 0 ? spot : null,
    iv: iv !== null && iv > 0 ? iv : null,
    delta: delta !== null && Math.abs(delta) <= 1 ? delta : null,
    tier: c.tier,
    side: c.side,
    flags: c.flags,
    sweep: (c.flags & FLAGS.sweep) !== 0,
    fundTag: words(payload.tags).some((w) => FALL_FUND_TAGS.includes(w)),
    cross: words(payload.report_flags).includes(FALL_CROSS_FLAG),
  };
}

export const FALL_NORM_COLUMNS = Object.freeze(["sig", "iv30", "ivp"]);

export const FDA_PRECISIONS = Object.freeze(["day", "month", "quarter", "half", "early", "mid", "late", "year"]);

export const FDA_STATE = Object.freeze({ clear: 0, within: 1, overlap: 2 });

const plusDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

export function fdaContextOf(block, session = null) {
  const names = new Map();
  if (!block || typeof block !== "object" || block.status !== "ok" || !Array.isArray(block.rows)) return { known: false, session: null, through: null, names };
  let last = null, sorted = true, odd = false;
  for (const r of block.rows) {
    const g = r && r.tgt;
    const from = g && realDay(g.from) ? g.from : null;
    if (from !== null) {
      if (last !== null && from < last) sorted = false;
      last = from;
    }
    const t = upper(r && r.t);
    if (!TICKER_RE.test(t) || from === null || !realDay(g.to) || from > g.to || !FDA_PRECISIONS.includes(g.p)) {
      odd = true;
      continue;
    }
    if (!names.has(t)) names.set(t, []);
    names.get(t).push({ from, to: g.to, p: g.p });
  }
  const day = realDay(session) ? session : null;
  const h = block.horizonDays;
  let through = null;
  if (day !== null && !odd && Number.isSafeInteger(h) && h > 0 && block.unparsed === 0 && Number.isSafeInteger(block.inWindow)) {
    const end = plusDays(day, h);
    if (block.inWindow <= block.rows.length) through = end;
    else if (sorted && last !== null) {
      const before = plusDays(last, -1);
      through = before < end ? before : end;
    }
  }
  return { known: true, session: day, through, names };
}

const byWindow = (a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0);

export function catalystBefore(ctx, session, t, expiry) {
  const f = ctx && ctx.fda;
  if (!f || !(f.names instanceof Map) || !realDay(session) || !realDay(expiry) || expiry < session) return { state: "unknown" };
  const hits = (f.names.get(t) || []).filter((r) => r.from <= expiry && r.to >= session).sort(byWindow);
  const inside = hits.find((r) => r.from >= session && r.to <= expiry);
  if (inside) return { state: "within", from: inside.from, to: inside.to, p: inside.p };
  if (hits.length) return { state: "overlap", from: hits[0].from, to: hits[0].to, p: hits[0].p };
  if (!f.known || f.through === null || f.session === null || f.session > session || expiry > f.through) return { state: "unknown" };
  return { state: "clear" };
}

export const fdaCode = (c) => (c && Object.hasOwn(FDA_STATE, c.state) ? FDA_STATE[c.state] : null);

export const fdaWindow = (c) => (c && (c.state === "within" || c.state === "overlap") ? (c.from === c.to ? c.from : c.from + "/" + c.to) : null);

export const fdaCodeOk = (v) => v === 0 || v === 1 || v === 2;

export function fdaWindowOk(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}(\/\d{4}-\d{2}-\d{2})?$/.test(s)) return false;
  const [from, to = from] = s.split("/");
  return realDay(from) && realDay(to) && from <= to && (to !== from || s.length === 10);
}

export const FALL_PEERS = Object.freeze({ max: 5 });

export function peersContextOf(rel) {
  if (!Array.isArray(rel) || rel.length !== 5) return null;
  const [v, status, session, t, p] = rel;
  if (v !== RELATIONS_VERSION || status !== "ok" || !Array.isArray(t) || !Array.isArray(p) || p.length !== t.length) return null;
  const map = new Map();
  for (let i = 0; i < t.length; i++) {
    const name = upper(t[i]);
    if (!TICKER_RE.test(name)) continue;
    const flat = Array.isArray(p[i]) ? p[i] : [];
    const list = [];
    for (let k = 0; k + 1 < flat.length && list.length < FALL_PEERS.max; k += 2) {
      const j = flat[k];
      const q = Number.isSafeInteger(j) && j >= 0 && j < t.length ? upper(t[j]) : "";
      if (TICKER_RE.test(q) && q !== name && !list.includes(q)) list.push(q);
    }
    map.set(name, list);
  }
  return { session: realDay(session) ? session : null, map };
}

export function fallContextOf({ session = null, t = null, ed = null, mcap = null, units = null, sig = null, iv30 = null, ivp = null, fda = null, fdaSession = null, rel = null } = {}) {
  const names = Array.isArray(t) ? t : [];
  const scaleOf = (key) => {
    const u = units && units[key];
    const s = Array.isArray(u) ? Number(u[1]) : null;
    return Number.isFinite(s) && s > 0 ? s : null;
  };
  const edScale = scaleOf("ed");
  const mcScale = scaleOf("mcap");
  const read = (col, key) => {
    const scale = scaleOf(key);
    return (i) => (Array.isArray(col) && scale !== null && Number.isFinite(col[i]) && col[i] > 0 ? col[i] / scale : null);
  };
  const sigAt = read(sig, "sig"), ivAt = read(iv30, "iv30"), pctAt = read(ivp, "ivp");
  const map = new Map();
  for (let i = 0; i < names.length; i++) {
    const name = upper(names[i]);
    if (!TICKER_RE.test(name)) continue;
    const e = Array.isArray(ed) && edScale !== null && Number.isFinite(ed[i]) ? ed[i] / edScale : null;
    const m = Array.isArray(mcap) && mcScale !== null && Number.isFinite(mcap[i]) && mcap[i] > 0 ? mcap[i] / mcScale : null;
    const p = Array.isArray(ivp) && scaleOf("ivp") !== null && Number.isFinite(ivp[i]) && ivp[i] >= 0 ? ivp[i] / scaleOf("ivp") : null;
    map.set(name, { ed: Number.isSafeInteger(e) && e >= 0 ? e : null, mc: m, sig: sigAt(i), iv30: ivAt(i), ivp: p !== null && p <= 100 ? p : null });
  }
  return { session: realDay(session) ? session : null, names: map, fda: fdaContextOf(fda, fdaSession), peers: peersContextOf(rel) };
}

export function stretchOf(k, spot, sig, sessions) {
  if (!(k > 0) || !(spot > 0) || !(sig > 0) || !Number.isSafeInteger(sessions) || sessions < 1) return null;
  const z = Math.abs(Math.log(k / spot)) / (sig * Math.sqrt(sessions));
  return Number.isFinite(z) ? z : null;
}

export function normsOf(p, u, session) {
  if (!p || !u) return { z: null, ivg: null, ivp: null };
  const left = sessionsBetween(session, p.e);
  const z = stretchOf(p.k, p.spot, u.sig, left === null ? null : Math.max(1, left));
  const ivg = Number.isFinite(p.iv) && p.iv > 0 && Number.isFinite(u.iv30) && u.iv30 > 0 ? (p.iv - u.iv30) * 100 : null;
  return { z, ivg, ivp: Number.isFinite(u.ivp) ? Math.round(u.ivp) : null };
}

const signedRound = (v, dp) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  const r = Number(fixedHalfUp(Math.abs(v), dp));
  return r === 0 ? 0 : v < 0 ? -r : r;
};

export function reportBefore(ctx, session, t, expiry) {
  if (!ctx || !(ctx.names instanceof Map)) return { known: false, before: false };
  const u = ctx.names.get(t);
  if (!u) return { known: false, before: false };
  if (u.ed === null) return { known: true, before: false };
  const elapsed = ctx.session ? sessionsBetween(ctx.session, session) : null;
  const life = sessionsBetween(session, expiry);
  if (elapsed === null || life === null) return { known: false, before: false };
  const lead = u.ed - elapsed;
  return { known: true, before: lead >= 0 && lead <= life, lead };
}

export function judge(p, { session, ctx = null, rule = FALL_RULE } = {}) {
  if (!p) return { bucket: "unshaped" };
  const day = easternDay(p.at);
  if (day !== session) return { bucket: "other-day" };
  if ((p.flags & (FLAGS.multiLeg | FLAGS.excluded | FLAGS.canceled)) !== 0 || p.cross) return { bucket: "leg" };
  if (!notionalAgrees(p.cents / 100, p.size, p.price, multiplierOf(p.t))) return { bucket: "adjusted" };
  if ((p.flags & FLAGS.extended) !== 0) return { bucket: "extended" };
  if (p.fundTag || FUNDS.has(p.t)) return { bucket: "fund" };
  if (p.cents < rule.premiumMinCents) return { bucket: "small" };
  if (!(p.side > 0) || (p.tier !== "A" && p.tier !== "a")) return { bucket: "not-bought" };
  if (p.spot === null || !(p.r === "c" ? p.k > p.spot : p.k < p.spot)) return { bucket: "not-otm" };
  const dte = daysTo(day, p.e);
  if (dte === null || dte < rule.tenorMin || dte > rule.tenorMax) return { bucket: "tenor" };
  if (p.oi === null || p.vol === null || !(p.vol > p.oi)) return { bucket: "seasoned" };
  const rep = reportBefore(ctx, session, p.t, p.e);
  if (rep.before) return { bucket: "report" };
  return { bucket: "pass", dte, reportKnown: rep.known, catalyst: catalystBefore(ctx, session, p.t, p.e) };
}

export function elasticityOf(p) {
  if (p.delta === null || p.spot === null || !(p.price > 0)) return null;
  const om = (Math.abs(p.delta) * p.spot) / p.price;
  return Number.isFinite(om) && om > 0 ? om : null;
}

export function componentsOf(p, { mc = null, rule = FALL_RULE } = {}) {
  const oi = Math.max(p.oi, 1);
  const open = Math.min(1, Math.log2(1 + p.size / oi) / Math.log2(1 + rule.openSat));
  const crowd = clamp01(Math.log2(p.vol / oi) / Math.log2(rule.crowdSat));
  const om = elasticityOf(p);
  const lever = om === null ? null : clamp01(Math.log(om / rule.leverFloor) / Math.log(rule.leverSat / rule.leverFloor));
  const urge = Math.min(1, (p.tier === "A" ? rule.urge.A : rule.urge.a) + (p.sweep ? rule.urge.sweep : 0));
  const share = mc !== null && mc > 0 ? p.cents / 100 / mc : null;
  const reach = share === null ? null : clamp01(Math.log10(share / rule.reachFloor) / Math.log10(rule.reachSat / rule.reachFloor));
  return { open, lever, urge, reach, crowd, om };
}

export function scoreOf(parts, rule = FALL_RULE) {
  let sum = 0;
  let weight = 0;
  for (const key of FALL_COMPONENTS) {
    const v = parts[key];
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    sum += rule.weights[key] * v;
    weight += rule.weights[key];
  }
  return weight > 0 ? Math.round((100 * sum) / weight) : null;
}

export function levelOf(score, rule = FALL_RULE) {
  if (score === null) return null;
  return score >= rule.strongAt ? "strong" : score >= rule.flagAt ? "flag" : "watch";
}

export const clusterKey = (p) => p.t + "|" + p.r + "|" + p.e;

const pct = (v) => (v === null || v === undefined ? null : Number(fixedHalfUp(v, 0, 2)));

export function rowOf(p, verdict, parts, score, level, norms = null) {
  return {
    id: p.id,
    ts: p.at,
    t: p.t,
    r: p.r,
    k: p.k,
    e: p.e,
    d: verdict.dte,
    sz: p.size,
    px: p.price,
    pc: p.cents,
    oi: p.oi,
    vol: p.vol,
    sp: p.spot,
    iv: p.iv,
    dl: p.delta,
    om: parts.om === null ? null : Number(fixedHalfUp(parts.om, 1)),
    sw: p.sweep ? 1 : 0,
    tr: p.tier,
    s: score,
    lv: level,
    c: [pct(parts.open), pct(parts.lever), pct(parts.urge), pct(parts.reach), pct(parts.crowd)],
    ck: clusterKey(p),
    rk: verdict.reportKnown ? 1 : 0,
    fd: fdaCode(verdict.catalyst),
    fdw: fdaWindow(verdict.catalyst),
    z: norms ? signedRound(norms.z, 2) : null,
    ivg: norms ? signedRound(norms.ivg, 2) : null,
    ivp: norms && Number.isFinite(norms.ivp) ? norms.ivp : null,
  };
}

const blankFunnel = () => Object.fromEntries(FALL_FUNNEL.map((k) => [k, 0]));

const blankLevels = () => ({ watch: { n: 0, pc: 0 }, flag: { n: 0, pc: 0 }, strong: { n: 0, pc: 0 } });

export function clusterScore(c, rule = FALL_RULE) {
  const bonus = rule.clusterStep * Math.log2(Math.max(1, c.n));
  return Math.min(100, Math.round(c.top + bonus));
}

export function createFallBook({ limits = FALL_LIMITS, rule = FALL_RULE } = {}) {
  let session = null;
  let since = null;
  let funnel = blankFunnel();
  let levels = blankLevels();
  let seen = new Set();
  let order = [];
  let clusters = new Map();
  let news = new Map();
  let heard = [];
  let heardGen;
  let cuts = new Map();
  let skipFrom = null;
  let newsRev = 0;
  let lastAt = null;
  let ctx = null;
  let mkt = null;
  let dropped = 0;

  function reset(next, at) {
    session = next;
    since = at;
    funnel = blankFunnel();
    levels = blankLevels();
    seen = new Set();
    order = [];
    clusters = new Map();
    lastAt = null;
    mkt = null;
    dropped = 0;
  }

  function open(next, at) {
    if (!realDay(next)) return false;
    if (session !== next) reset(next, at);
    return true;
  }

  function remember(id) {
    if (seen.has(id)) return false;
    seen.add(id);
    order.push(id);
    if (order.length > limits.seenMax) seen.delete(order.shift());
    return true;
  }

  function cluster(p, row) {
    const key = row.ck;
    let c = clusters.get(key);
    if (!c) {
      if (clusters.size >= limits.clustersMax) { dropped++; return null; }
      c = { ck: key, t: p.t, r: p.r, e: p.e, first: p.at, last: p.at, n: 0, ct: 0, pc: 0, ks: new Set(), top: 0, bk: null, sw: 0, strong: 0, flag: 0, ss: null, ssp: null, ssm: null, z: null, ivg: null, fd: null, fdw: null };
      clusters.set(key, c);
    }
    if (c.fd === null && fdaCodeOk(row.fd)) {
      c.fd = row.fd;
      c.fdw = fdaWindowOk(row.fdw) ? row.fdw : null;
    }
    c.n++;
    c.ct += p.size;
    c.pc += p.cents;
    c.ks.add(p.k);
    if (p.at < c.first) c.first = p.at;
    if (p.at > c.last) c.last = p.at;
    if (row.s > c.top) { c.top = row.s; c.bk = strikeOk(row.k); c.z = row.z; c.ivg = row.ivg; }
    if (p.sweep) c.sw++;
    if (row.lv === "strong") c.strong++;
    if (row.lv === "flag") c.flag++;
    if (c.ss === null && clusterScore(c, rule) >= rule.strongAt) { c.ss = p.at; c.ssp = Number.isFinite(p.spot) && p.spot > 0 ? p.spot : null; c.ssm = marketAt(p.at); }
    return c;
  }

  function mark(p) {
    if (!p || p.t !== FALL_MARKET.t || p.spot === null || !(p.spot > 0) || (p.flags & (FLAGS.extended | FLAGS.canceled)) !== 0) return;
    if (mkt === null || p.at >= mkt.at) mkt = { at: p.at, px: p.spot };
  }

  const marketAt = (at) => (mkt !== null && Math.abs(at - mkt.at) <= FALL_MARKET.freshMs ? mkt.px : null);

  function add(payload) {
    const p = fallPrintOf(payload);
    mark(p);
    if (session === null) return { bucket: "other-day", row: null };
    const verdict = judge(p, { session, ctx, rule });
    if (verdict.bucket !== "pass") {
      funnel[verdict.bucket]++;
      return { bucket: verdict.bucket, row: null };
    }
    if (!remember(p.id)) {
      funnel.duplicate++;
      return { bucket: "duplicate", row: null };
    }
    funnel.pass++;
    if (lastAt === null || p.at > lastAt) lastAt = p.at;
    const u = ctx && ctx.names instanceof Map ? ctx.names.get(p.t) : null;
    const parts = componentsOf(p, { mc: u ? u.mc : null, rule });
    const score = scoreOf(parts, rule);
    const level = levelOf(score, rule);
    const row = rowOf(p, verdict, parts, score, level, normsOf(p, u, session));
    levels[level].n++;
    levels[level].pc += p.cents;
    cluster(p, row);
    return { bucket: "pass", row };
  }

  function keepHeadline(t, ts, h) {
    let list = news.get(t);
    if (!list) {
      if (news.size >= limits.newsNames) {
        if (skipFrom === null || ts < skipFrom) skipFrom = ts;
        return false;
      }
      list = [];
      news.set(t, list);
    }
    if (list.some((x) => x.ts === ts && x.h === h)) return false;
    list.push({ ts, h });
    list.sort((a, b) => a.ts - b.ts);
    if (list.length > limits.newsPerName) {
      const gone = list.shift();
      const cut = cuts.get(t);
      if (cut === undefined || gone.ts > cut) cuts.set(t, gone.ts);
    }
    newsRev++;
    return true;
  }

  function headline({ ts, tickers, headline: text }) {
    if (!Number.isFinite(ts) || typeof text !== "string" || !text.trim()) return 0;
    const names = (Array.isArray(tickers) ? tickers : []).map(upper).filter((t) => TICKER_RE.test(t));
    const h = text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u2064\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, limits.headlineMax);
    let kept = 0;
    for (const t of new Set(names)) if (keepHeadline(t, ts, h)) kept++;
    return kept;
  }

  function hear(at, gen = null) {
    if (!Number.isFinite(at)) return false;
    const last = heard[heard.length - 1];
    if (last && heardGen === gen && at >= last[0]) {
      if (at <= last[1]) return true;
      last[1] = at;
    } else {
      if (last && at <= last[1]) return false;
      heard.push([at, at]);
      heardGen = gen;
      if (heard.length > FALL_HEARD.intervals) heard.shift();
    }
    newsRev++;
    return true;
  }

  function addHeard(list) {
    const live = heard.length ? heard[heard.length - 1] : null;
    const all = heard.concat(list).filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[0] <= x[1]).map((x) => [x[0], x[1]]);
    all.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const out = [];
    for (const x of all) {
      const last = out[out.length - 1];
      if (last && x[0] <= last[1]) { if (x[1] > last[1]) last[1] = x[1]; }
      else out.push(x);
    }
    heard = out.slice(-FALL_HEARD.intervals);
    if (!live || heard[heard.length - 1][1] !== live[1]) heardGen = undefined;
  }

  const heardOver = (a, b) => heard.some((x) => x[0] <= a && b <= x[1]);

  function newsFor(c) {
    const list = news.get(c.t) || [];
    let before = 0;
    let after = null;
    for (const x of list) {
      if (x.ts < c.first && x.ts >= c.first - rule.newsBeforeMs) before++;
      else if (x.ts >= c.first && after === null) after = x;
    }
    const cut = cuts.has(c.t) ? cuts.get(c.t) : null;
    const lost = (a) => (cut !== null && cut >= a) || (!news.has(c.t) && skipFrom !== null);
    const from = c.first - rule.newsBeforeMs;
    const end = heard.length ? heard[heard.length - 1][1] : null;
    const knownBefore = heardOver(from, c.first) && !lost(from);
    const knownAfter = after !== null ? heardOver(c.first, after.ts) && !lost(c.first) : end !== null && end >= c.first && heardOver(c.first, end) && !lost(c.first);
    return {
      nb: knownBefore ? before : null,
      na: after !== null && knownAfter ? { ts: after.ts, min: Math.round((after.ts - c.first) / 60000), h: after.h } : null,
      nau: knownAfter ? 0 : 1,
    };
  }

  function newsDump() {
    const rows = [];
    for (const [t, list] of news) for (const x of list) rows.push([x.ts, t, x.h]);
    rows.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    const kept = rows.slice(0, FALL_HEARD.keep);
    const floor = rows.length > kept.length ? rows[kept.length][0] : null;
    return {
      v: FALL_HEARD.v, rev: newsRev, floor, skip: skipFrom,
      heard: heard.map((x) => [x[0], x[1]]), cuts: [...cuts.entries()], rows: kept,
    };
  }

  function newsRestore(saved) {
    if (!saved || typeof saved !== "object" || saved.v !== FALL_HEARD.v || !Array.isArray(saved.rows) || !Array.isArray(saved.heard)) return false;
    for (const r of saved.rows) {
      if (!Array.isArray(r) || !Number.isFinite(r[0]) || typeof r[1] !== "string" || !TICKER_RE.test(r[1]) || typeof r[2] !== "string") continue;
      keepHeadline(r[1], r[0], r[2].slice(0, limits.headlineMax));
    }
    for (const c of Array.isArray(saved.cuts) ? saved.cuts : []) {
      if (!Array.isArray(c) || typeof c[0] !== "string" || !Number.isFinite(c[1])) continue;
      const cut = cuts.get(c[0]);
      if (cut === undefined || c[1] > cut) cuts.set(c[0], c[1]);
    }
    if (Number.isFinite(saved.skip) && (skipFrom === null || saved.skip < skipFrom)) skipFrom = saved.skip;
    const floor = Number.isFinite(saved.floor) ? saved.floor : null;
    const kept = saved.heard
      .filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[0] <= x[1] && (floor === null || x[1] > floor))
      .map((x) => [floor === null ? x[0] : Math.max(x[0], floor + 1), x[1]]);
    addHeard(kept);
    newsRev++;
    return true;
  }

  const ivpOf = (t) => {
    const u = ctx && ctx.names instanceof Map ? ctx.names.get(t) : null;
    return u && Number.isFinite(u.ivp) ? Math.round(u.ivp) : null;
  };

  const strikeOk = (k) => (Number.isFinite(k) && k > 0 ? k : null);

  const sideKey = (c) => c.t + "|" + c.r;

  function sidesOf() {
    const out = new Map();
    for (const c of clusters.values()) {
      if (clusterScore(c, rule) < rule.flagAt) continue;
      const k = sideKey(c);
      const x = out.get(k);
      if (x) { x.n++; x.pc += c.pc; } else out.set(k, { n: 1, pc: c.pc });
    }
    return out;
  }

  function peersOf(c, sides) {
    const list = ctx && ctx.peers && ctx.peers.map instanceof Map ? ctx.peers.map.get(c.t) : undefined;
    if (!Array.isArray(list)) return { pk: null, pf: null, pn: [] };
    const hit = list.filter((q) => sides.has(sideKey({ t: q, r: c.r })));
    return { pk: list.length, pf: hit.length, pn: hit };
  }

  function othersOf(c, sides) {
    const all = sides.get(sideKey(c));
    const self = clusterScore(c, rule) >= rule.flagAt;
    return { ox: all ? all.n - (self ? 1 : 0) : 0, oxp: all ? all.pc - (self ? c.pc : 0) : 0, oxf: dropped > 0 ? 1 : 0 };
  }

  const shownRow = (c, sides) => ({
    ck: c.ck, t: c.t, r: c.r, e: c.e, first: c.first, last: c.last, n: c.n, ct: c.ct, pc: c.pc,
    ks: c.ks.size, top: c.top, bk: strikeOk(c.bk), s: clusterScore(c, rule), sw: c.sw, strong: c.strong, flag: c.flag, ...newsFor(c),
    z: Number.isFinite(c.z) ? c.z : null, ivg: Number.isFinite(c.ivg) ? c.ivg : null, ivp: ivpOf(c.t),
    fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,
    ss: Number.isFinite(c.ss) ? c.ss : null,
    ssp: Number.isFinite(c.ssp) ? c.ssp : null,
    ssm: Number.isFinite(c.ssm) ? c.ssm : null,
    ...othersOf(c, sides),
    ...peersOf(c, sides),
  });

  function clusterRows(max = limits.clustersSent) {
    const sides = sidesOf();
    const all = [...clusters.values()].map((c) => shownRow(c, sides));
    all.sort((a, b) => b.s - a.s || b.pc - a.pc || (a.ck < b.ck ? -1 : a.ck > b.ck ? 1 : 0));
    return all.slice(0, max);
  }

  function alertRows(max = limits.alertsSent) {
    const all = [];
    const sides = sidesOf();
    for (const c of clusters.values()) if (c.ss !== null) all.push({ ...shownRow(c, sides), ss: c.ss });
    all.sort((a, b) => b.ss - a.ss || b.s - a.s || (a.ck < b.ck ? -1 : a.ck > b.ck ? 1 : 0));
    return all.slice(0, max);
  }

  function dump() {
    if (session === null) return null;
    return {
      session,
      since,
      lastAt,
      funnel: { ...funnel },
      levels: { watch: { ...levels.watch }, flag: { ...levels.flag }, strong: { ...levels.strong } },
      clusters: [...clusters.values()]
        .sort((a, b) => b.top - a.top || b.pc - a.pc || (a.ck < b.ck ? -1 : a.ck > b.ck ? 1 : 0))
        .slice(0, limits.clustersMax)
        .map((c) => ({ ...c, ks: [...c.ks].slice(0, FALL_STORE.strikesKept) })),
      seen: order.slice(-limits.seenMax),
      dropped,
    };
  }

  function restore(saved) {
    if (!saved || typeof saved !== "object" || !realDay(saved.session)) return false;
    if (session !== null && session !== saved.session) return false;
    if (session === null) reset(saved.session, Number.isFinite(saved.since) ? saved.since : null);
    if (Number.isFinite(saved.since) && (since === null || saved.since < since)) since = saved.since;
    for (const k of FALL_FUNNEL) {
      const v = saved.funnel && saved.funnel[k];
      if (Number.isSafeInteger(v) && v > 0) funnel[k] += v;
    }
    for (const lv of FALL_LEVELS) {
      const v = saved.levels && saved.levels[lv];
      if (v && Number.isSafeInteger(v.n) && Number.isSafeInteger(v.pc)) { levels[lv].n += v.n; levels[lv].pc += v.pc; }
    }
    if (Number.isSafeInteger(saved.dropped) && saved.dropped > 0) dropped += saved.dropped;
    for (const c of Array.isArray(saved.clusters) ? saved.clusters : []) {
      if (!c || typeof c.ck !== "string") continue;
      const held = clusters.get(c.ck);
      if (!held && clusters.size >= limits.clustersMax) { dropped++; continue; }
      const ks = new Set(Array.isArray(c.ks) ? c.ks.filter((k) => Number.isFinite(k)) : []);
      const ss = Number.isFinite(c.ss) ? c.ss : null;
      if (!held) {
        const fresh = { ck: c.ck, t: c.t, r: c.r, e: c.e, first: c.first, last: c.last, n: c.n, ct: c.ct, pc: c.pc, ks, top: c.top, bk: strikeOk(c.bk), sw: c.sw, strong: c.strong, flag: c.flag, ss, ssp: ss !== null && Number.isFinite(c.ssp) && c.ssp > 0 ? c.ssp : null, z: Number.isFinite(c.z) ? c.z : null, ivg: Number.isFinite(c.ivg) ? c.ivg : null, ssm: ss !== null && Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null, fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null };
        if (fresh.ss === null && clusterScore(fresh, rule) >= rule.strongAt) fresh.ss = Number.isFinite(c.last) ? c.last : null;
        clusters.set(c.ck, fresh);
        continue;
      }
      held.n += c.n; held.ct += c.ct; held.pc += c.pc; held.sw += c.sw; held.strong += c.strong; held.flag += c.flag;
      for (const k of ks) held.ks.add(k);
      if (c.first < held.first) held.first = c.first;
      if (c.last > held.last) held.last = c.last;
      if (c.top > held.top) { held.top = c.top; held.bk = strikeOk(c.bk); held.z = Number.isFinite(c.z) ? c.z : null; held.ivg = Number.isFinite(c.ivg) ? c.ivg : null; }
      if (ss !== null && (held.ss === null || ss < held.ss)) { held.ss = ss; held.ssp = Number.isFinite(c.ssp) && c.ssp > 0 ? c.ssp : null; held.ssm = Number.isFinite(c.ssm) && c.ssm > 0 ? c.ssm : null; }
      if (held.ss === null && clusterScore(held, rule) >= rule.strongAt) { held.ss = held.last; held.ssp = null; held.ssm = null; }
      if (held.fd === null && fdaCodeOk(c.fd)) { held.fd = c.fd; held.fdw = fdaWindowOk(c.fdw) ? c.fdw : null; }
    }
    for (const id of Array.isArray(saved.seen) ? saved.seen : []) if (typeof id === "string") remember(id);
    if (Number.isFinite(saved.lastAt) && (lastAt === null || saved.lastAt > lastAt)) lastAt = saved.lastAt;
    return true;
  }

  function meta() {
    return {
      v: FALL_VERSION,
      rule: rule.name,
      session,
      since: since === null ? null : new Date(since).toISOString(),
      lastAt,
      funnel: { ...funnel },
      levels: { watch: { ...levels.watch }, flag: { ...levels.flag }, strong: { ...levels.strong } },
      clusters: clusterRows(),
      alerts: alertRows(),
      ctx: { names: ctx && ctx.names instanceof Map ? ctx.names.size : 0, session: ctx ? ctx.session : null },
    };
  }

  return {
    open,
    add,
    headline,
    hear,
    heard: () => heard.map((x) => [x[0], x[1]]),
    newsDump,
    newsRestore,
    meta,
    dump,
    restore,
    clusterRows,
    alertRows,
    setContext: (next) => { ctx = next && next.names instanceof Map ? next : null; },
    context: () => ctx,
    session: () => session,
    funnel: () => ({ ...funnel }),
    read: () => FALL_FUNNEL.reduce((n, k) => n + funnel[k], 0),
    size: () => clusters.size,
  };
}

export const flagged = (row, rule = FALL_RULE) => row && Number.isFinite(row.s) && row.s >= rule.flagAt;
