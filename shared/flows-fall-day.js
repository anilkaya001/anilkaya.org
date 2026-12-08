import { FALL_LIMITS, FALL_RULE, realDay } from "./flows-fall.js";
import { FALL_NOTE } from "./flows-fall-note.js";
import { easternDay, isTradingDay, sessionClose } from "./flows-freshness.js";

export const FALL_DAY = Object.freeze({
  v: 1,
  rowsMax: FALL_LIMITS.alertsSent,
  dueAfterMs: 5 * 60 * 1000,
  windowMs: 6 * 60 * 60 * 1000,
  listMax: 30,
  capBytes: 64 * 1024,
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
    id: c.ck, t: c.t, r: c.r, e: c.e, s: c.s, top: finite(c.top) ? c.top : null, n: c.n,
    ct: finite(c.ct) ? c.ct : null, pc: c.pc, ks: whole(c.ks) ? c.ks : null, sw: whole(c.sw) ? c.sw : null,
    first: finite(c.first) ? c.first : null, last: finite(c.last) ? c.last : null, ss: c.ss,
    nb: whole(c.nb) ? c.nb : null, na: c.na && finite(c.na.min) ? c.na.min : null,
    note: note ? { by: note.by, text: note.text, at: note.at } : null,
  };
}

export function fallDayDoc(frames, session, at) {
  if (!realDay(session) || !Array.isArray(frames)) return null;
  const wf = frames.find((f) => f && f.k === "wf");
  const meta = wf && wf.meta && typeof wf.meta === "object" ? wf.meta : null;
  if (!meta || meta.session !== session || !Array.isArray(meta.alerts)) return null;
  const wn = frames.find((f) => f && f.k === "wn");
  const notes = new Map();
  for (const r of wn && Array.isArray(wn.rows) ? wn.rows : []) {
    if (!r || typeof r.id !== "string" || r.session !== session) continue;
    const n = noteOf(r.note, r.id);
    if (n) notes.set(r.id, n);
  }
  const clusters = [];
  const seen = new Set();
  for (const c of meta.alerts) {
    const row = clusterOf(c, notes);
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    clusters.push(row);
  }
  clusters.sort((a, b) => (b.s - a.s) || (b.pc - a.pc) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const funnel = {};
  for (const [k, v] of Object.entries(meta.funnel && typeof meta.funnel === "object" ? meta.funnel : {})) if (/^[a-z][a-zA-Z]{0,23}$/.test(k) && whole(v)) funnel[k] = v;
  const levels = {};
  for (const k of LEVELS) {
    const l = meta.levels && meta.levels[k];
    levels[k] = l && whole(l.n) && finite(l.pc) ? { n: l.n, pc: l.pc } : null;
  }
  const kept = clusters.slice(0, FALL_DAY.rowsMax);
  return {
    v: FALL_DAY.v, session, rule: typeof meta.rule === "string" ? meta.rule : FALL_RULE.name,
    writtenAt: new Date(at).toISOString(), funnel, levels,
    n: kept.length, cut: clusters.length - kept.length, clusters: kept,
  };
}

export function fallDayText(doc) {
  const text = JSON.stringify(doc);
  return new TextEncoder().encode(text).length <= FALL_DAY.capBytes ? text : null;
}

export function readFallDay(text, session) {
  let doc = null;
  try { doc = JSON.parse(text); } catch { return null; }
  if (!doc || typeof doc !== "object" || doc.v !== FALL_DAY.v || doc.session !== session || !Array.isArray(doc.clusters)) return null;
  return doc;
}
