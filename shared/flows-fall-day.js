import { FALL_RULE, fdaCodeOk, fdaWindowOk, realDay } from "./flows-fall.js";
import { FALL_ALERT, FALL_NOTE, othersOk, peersOk } from "./flows-fall-note.js";
import { easternDay, isTradingDay, sessionClose } from "./flows-freshness.js";

export const FALL_DAY = Object.freeze({
  v: 1,
  rowsMax: 400,
  dueAfterMs: 5 * 60 * 1000,
  windowMs: 6 * 60 * 60 * 1000,
  listMax: 30,
  capBytes: 256 * 1024,
});

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const whole = (v) => Number.isSafeInteger(v) && v >= 0;
const LEVELS = Object.freeze(["watch", "flag", "strong"]);

export function fallDayDue(at, clock = null) {
  if (!finite(at)) return null;
  const day = easternDay(at);
  if (!realDay(day) || !isTradingDay(day, clock)) return null;
  const close = sessionClose(day, clock);
  if (!finite(close)) return null;
  return at >= close + FALL_DAY.dueAfterMs && at < close + FALL_DAY.windowMs ? day : null;
}

function noteOf(n, id) {
  if (!n || typeof n !== "object" || typeof n.text !== "string" || !n.text || n.text.length > FALL_NOTE.textMax) return null;
  if (n.by !== "model" && n.by !== "rule") return null;
  return { by: n.by, text: n.text, at: finite(n.at) ? n.at : null, id };
}

function clusterOf(c, notes) {
  if (!c || typeof c !== "object" || typeof c.ck !== "string" || !c.ck || typeof c.t !== "string" || !c.t) return null;
  if ((c.r !== "c" && c.r !== "p") || !realDay(c.e) || !finite(c.s) || !finite(c.ss) || !finite(c.pc) || c.pc <= 0 || !Number.isSafeInteger(c.n) || c.n < 1) return null;
  const note = notes.get(c.ck) || null;
  return {
    id: c.ck, t: c.t, r: c.r, e: c.e, s: c.s, top: finite(c.top) ? c.top : null, bk: finite(c.bk) && c.bk > 0 ? c.bk : null, n: c.n,
    ct: finite(c.ct) ? c.ct : null, pc: c.pc, ks: whole(c.ks) ? c.ks : null, sw: whole(c.sw) ? c.sw : null,
    first: finite(c.first) ? c.first : null, last: finite(c.last) ? c.last : null, ss: c.ss,
    nb: whole(c.nb) ? c.nb : null, na: c.na && finite(c.na.min) ? c.na.min : null, nat: c.na && finite(c.na.min) && finite(c.na.ts) ? c.na.ts : null, nau: c.nau === 1 ? 1 : 0,
    note: note ? { by: note.by, text: note.text, at: note.at } : null,
    z: finite(c.z) ? c.z : null, ivg: finite(c.ivg) ? c.ivg : null, ivp: finite(c.ivp) ? c.ivp : null,
    fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,
    ssm: finite(c.ssm) && c.ssm > 0 ? c.ssm : null,
    ssp: finite(c.ssp) && c.ssp > 0 ? c.ssp : null,
    ...othersOk(c),
    ...peersOk(c),
  };
}

const plain = (v) => {
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return null; }
};

function gatesOf(rawFunnel, rawLevels) {
  const funnel = {};
  for (const [k, v] of Object.entries(rawFunnel && typeof rawFunnel === "object" ? rawFunnel : {})) if (/^[a-z][a-zA-Z-]{0,23}$/.test(k) && whole(v)) funnel[k] = v;
  const levels = {};
  for (const k of LEVELS) {
    const l = rawLevels && rawLevels[k];
    levels[k] = l && whole(l.n) && whole(l.pc) ? { n: l.n, pc: l.pc } : null;
  }
  return { funnel, levels };
}

export function fallDayGates(funnel, levels) {
  const g = gatesOf(plain(funnel), plain(levels));
  return { funnel: Object.keys(g.funnel).length ? g.funnel : null, levels: LEVELS.some((k) => g.levels[k]) ? g.levels : null };
}

export function fallDayDoc(src, session, at) {
  if (!realDay(session) || !finite(at) || !src || typeof src !== "object" || src.session !== session || !Array.isArray(src.alerts)) return null;
  const notes = new Map();
  for (const n of Array.isArray(src.notes) ? src.notes : []) {
    if (!n || typeof n.ck !== "string" || !n.ck) continue;
    const v = noteOf(n, n.ck);
    if (v) notes.set(n.ck, v);
  }
  const clusters = [];
  const seen = new Set();
  for (const c of src.alerts) {
    const row = clusterOf(c, notes);
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    clusters.push(row);
  }
  clusters.sort((a, b) => (b.s - a.s) || (b.pc - a.pc) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const { funnel, levels } = gatesOf(src.funnel, src.levels);
  const kept = clusters.slice(0, FALL_DAY.rowsMax);
  return {
    v: FALL_DAY.v, session, rule: typeof src.rule === "string" && src.rule ? src.rule : FALL_RULE.name,
    writtenAt: new Date(at).toISOString(), whole: src.whole === true, funnel, levels,
    n: kept.length, cut: clusters.length - kept.length, clusters: kept,
  };
}

const bytesOf = (text) => new TextEncoder().encode(text).length;

export function fallDayFit(doc) {
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.clusters)) return null;
  const at = (k) => ({ ...doc, n: k, cut: doc.cut + (doc.clusters.length - k), clusters: doc.clusters.slice(0, k) });
  if (bytesOf(JSON.stringify(doc)) <= FALL_DAY.capBytes) return doc;
  let lo = 0;
  let hi = doc.clusters.length;
  if (bytesOf(JSON.stringify(at(0))) > FALL_DAY.capBytes) return null;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (bytesOf(JSON.stringify(at(mid))) <= FALL_DAY.capBytes) lo = mid;
    else hi = mid - 1;
  }
  return at(lo);
}

export function fallDayText(doc) {
  const text = JSON.stringify(doc);
  return bytesOf(text) <= FALL_DAY.capBytes ? text : null;
}

export function readFallDay(text, session) {
  let doc = null;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!doc || typeof doc !== "object" || doc.v !== FALL_DAY.v || doc.session !== session || !Array.isArray(doc.clusters)) return null;
  return doc;
}

export function fallDayRows(doc) {
  if (!doc || typeof doc !== "object" || !realDay(doc.session) || !Array.isArray(doc.clusters)) return [];
  const out = [];
  for (const c of doc.clusters) {
    if (!c || typeof c.id !== "string" || !finite(c.ss)) continue;
    out.push({
      v: FALL_ALERT.v, id: c.id, ts: c.ss, session: doc.session, t: c.t, r: c.r, e: c.e, s: c.s, top: c.top, bk: finite(c.bk) && c.bk > 0 ? c.bk : null, n: c.n, ct: c.ct, pc: c.pc,
      ks: c.ks, sw: c.sw, first: c.first, last: c.last, note: c.note ? { by: c.note.by, text: c.note.text, at: c.note.at, k: null } : null,
      z: finite(c.z) ? c.z : null, ivg: finite(c.ivg) ? c.ivg : null, ivp: finite(c.ivp) ? c.ivp : null,
      fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,
      nb: Number.isSafeInteger(c.nb) && c.nb >= 0 ? c.nb : null, na: Number.isSafeInteger(c.na) && c.na >= 0 ? { min: c.na, ts: finite(c.nat) ? c.nat : null } : null, nau: c.nau === 1 ? 1 : 0,
      ssp: finite(c.ssp) && c.ssp > 0 ? c.ssp : null,
      ssm: finite(c.ssm) && c.ssm > 0 ? c.ssm : null,
      out: c.out && typeof c.out === "object" ? c.out : null,
      outB: c.outB && typeof c.outB === "object" ? c.outB : null,
      ...othersOk(c),
      ...peersOk(c),
    });
  }
  return out;
}
