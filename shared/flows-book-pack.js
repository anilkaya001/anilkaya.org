import { impactSession } from "./flows-calendar.js";
import { smileGate } from "./flows-gate.js";
import { isTickerShape } from "./flows-book-lex.js";

export const BOOK_PACK = Object.freeze({ V: 1, MARKET: "SPY", NAMES_MAX: 40, CLOSES: 260, EXPIRIES: 40, MOVES: 12, LOGO_CHARS: 14000 });

export const PACK_PARTS = Object.freeze({
  "card:": Object.freeze(["$.sessionDate", "$.sector", "$.engine.asOf", "$.engine.spot", "$.engine.expiries", "$.engine.event", "$.engine.pLaw.params", "$.engine.pLaw.grade", "$.panels.context.candles", "$.panels.context.breaks"]),
  "card-x:": Object.freeze(["$.ivDyn", "$.term.expiries", "$.term.eventMove.sd", "$.earnings.next", "$.earnings.events", "$.vx.parts.dividends.x"]),
  "logo:": Object.freeze(["$.type", "$.b64"]),
  "relations": Object.freeze(["$.t", "$.bm", "$.r2"]),
  "universe": Object.freeze(["$.t", "$.sessionDate", "$.cols.iv30", "$.cols.iv30p"]),
  "roster": Object.freeze(["$.depth"]),
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const near = (v, places) => { const unit = 10 ** Math.abs(places); return places >= 0 ? Math.round(v * unit) / unit : Math.round(v / unit) * unit; };
const dp = (v, d) => (fin(v) ? near(v, d) : null);
const sig = (v, n) => (fin(v) ? (v === 0 ? 0 : near(v, n - 1 - Math.floor(Math.log10(Math.abs(v))))) : null);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (d) => typeof d === "string" && DAY_RE.test(d);
const list = (v) => (Array.isArray(v) ? v : []);

export function packIds(names) {
  const all = [...new Set([BOOK_PACK.MARKET, ...names])];
  return ["universe", "roster", "relations", ...all.map((t) => "card:" + t), ...all.map((t) => "card-x:" + t), ...all.map((t) => "logo:" + t)];
}

export function readNames(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > BOOK_PACK.NAMES_MAX) return null;
  const names = [...new Set(raw.map((t) => (typeof t === "string" ? t.trim().toUpperCase() : "")))];
  return names.every(isTickerShape) ? names : null;
}

const SVI = new Set(["svi", "svi-repaired", "svi-af", "essvi", "essvi-interp"]);

function shapeExpiry(e) {
  const f = e && e.forward, s = e && e.smile;
  if (!e || !isDay(e.expiry) || !fin(e.T) || !(e.T > 0) || !f || !(f.F > 0) || !(f.D > 0) || !s) return null;
  const gate = smileGate(s), p = s.params || {}, atm = dp(s.atmIv, 4);
  const curve = gate.sound ? (SVI.has(s.method) ? [p.a, p.b, p.rho, p.m, p.sigma].map((v) => sig(v, 7)) : s.method === "curve" ? { m: "curve", b: s.base, k: s.knots, p } : { m: s.method, ...p }) : null;
  if (Array.isArray(curve) && !curve.every(fin)) return null;
  if (curve === null && !(atm > 0)) return null;
  return [e.expiry, dp(e.T, 5), sig(f.F, 7), sig(f.D, 8), gate.state, atm, list(s.kq).length === 2 ? s.kq.map((v) => dp(v, 3)) : null, curve];
}

const usualTime = (events) => {
  const last = events.slice(0, 4).map((e) => e[1]).filter((t) => t === "premarket" || t === "postmarket");
  return last.length >= 3 && last.every((t) => t === last[0]) ? last[0] : null;
};

export function shapeReport(next, events, event, eventSd) {
  const past = list(events).filter((e) => Array.isArray(e) && isDay(e[0]));
  const moves = past.map((e) => e[3]).filter((m) => fin(m) && m > -1).slice(0, BOOK_PACK.MOVES).map((m) => dp(m, 4));
  const days = past.map((e) => impactSession(e[0], e[1])).filter(Boolean).map((i) => i.late);
  const d = next && isDay(next.d) ? next.d : event && isDay(event.date) ? event.date : null;
  if (d === null) return days.length ? { d: null, w: null, s: null, r: null, ok: false, j: null, m: moves, p: days } : null;
  const said = next && (next.when === "premarket" || next.when === "postmarket") ? next.when : null, time = said || usualTime(past);
  const hit = impactSession(d, time), j = event && fin(event.jq) && event.jq > 0 ? event.jq : fin(eventSd) && eventSd > 0 ? eventSd : null;
  return { d, w: time, s: said ? "stated" : time ? "past" : "unknown", r: hit ? hit.late : null, ok: !!(next && next.confirmed), j: dp(j, 5), m: moves, p: days };
}

function shapeDividend(x) {
  if (!x || x.none === true) return null;
  if (isDay(x.nextEx)) return { d: x.nextEx, k: "declared" };
  const from = x.expected && isDay(x.expected.from) ? x.expected.from : null, to = x.expected && isDay(x.expected.to) ? x.expected.to : null;
  return from && to ? { d: from, to, k: "expected" } : null;
}

export function shapeName(t, card, extra, relation) {
  const [session, sector, asOf, spot, expiries, event, law, grade, candles, breaks] = card;
  const closes = new Map();
  const cut = list(breaks).map((b) => (typeof b === "string" ? b : b && b.date)).filter(isDay).sort().pop() || null;
  for (const c of list(candles)) if (Array.isArray(c) && isDay(c[0]) && fin(c[4]) && c[4] > 0 && (cut === null || c[0] >= cut)) closes.set(c[0], sig(c[4], 7));
  const day = isDay(asOf) ? asOf : isDay(session) ? session : null;
  const px = fin(spot) && spot > 0 ? spot : closes.get(day) || [...closes.values()].pop() || null;
  if (day === null || px === null) return null;
  const [dyn, term, eventSd, next, events, dividends] = extra || [];
  const fits = list(expiries).map(shapeExpiry).filter(Boolean), had = new Set(fits.map((e) => e[0]));
  const rest = list(term).filter((e) => e && isDay(e.expiry) && !had.has(e.expiry) && fin(e.iv) && e.iv > 0).map((e) => [e.expiry, dp(e.iv, 4)]).slice(0, BOOK_PACK.EXPIRIES);
  const g = law && fin(law.sigma2Next) && law.sigma2Next > 0 && fin(law.omega) && fin(law.alpha) && fin(law.beta) && law.alpha + law.beta < 1 ? law : null;
  return {
    rec: {
      t, s: isDay(session) ? session : day, at: day, px: sig(px, 7), sec: typeof sector === "string" ? sector : null,
      ex: fits, xt: rest,
      g: g ? [sig(g.omega, 6), dp(g.alpha, 4), dp(g.beta, 4), sig(g.sigma2Next, 6), fin(grade) ? grade : null] : null,
      v: dyn && dyn.status === "ok" && fin(dyn.spotVolCorr) && fin(dyn.volOfVolRel) && fin(dyn.phi) ? [dp(dyn.spotVolCorr, 3), dp(dyn.volOfVolRel, 4), dp(dyn.phi, 4), dp(dyn.iv, 4)] : null,
      ev: shapeReport(next, events, event, eventSd), dv: shapeDividend(dividends),
      b: relation ? relation[0] : null, r2: relation ? relation[1] : null,
    },
    closes,
  };
}

const jsonOf = (part) => { if (typeof part !== "string") return null; try { return JSON.parse(part); } catch { return null; } };

export function buildPack(names, rows) {
  const parts = new Map(rows.map((r) => [r.id, jsonOf(r.part)]));
  const uni = parts.get("universe"), ros = parts.get("roster"), rel = parts.get("relations");
  const uniT = list(uni && uni[0]), covered = new Set([...uniT, ...Object.keys(ros && typeof ros === "object" ? ros : {})]), before = new Map(uniT.map((t, i) => [t, uni[3] && uni[2] && uni[2][i] > 0 && uni[3][i] > 0 ? dp(uni[3][i] / uni[2][i], 4) : null]));
  const relT = list(rel && rel[0]), relation = new Map(relT.map((t, i) => [t, [dp(rel[1][i] / 100, 2), dp(rel[2][i] / 100, 2)]]));
  const out = [], absent = [], logos = {}, all = [...new Set([BOOK_PACK.MARKET, ...names])];
  for (const t of all) {
    const card = parts.get("card:" + t);
    if (!card && !covered.has(t)) { absent.push([t, "cover"]); continue; }
    const shaped = card ? shapeName(t, card, parts.get("card-x:" + t), relation.get(t) || null) : null;
    if (!shaped) { absent.push([t, "card"]); continue; }
    out.push({ ...shaped, rec: { ...shaped.rec, u: uni && uni[1] === shaped.rec.at ? before.get(t) || null : null } });
    const logo = parts.get("logo:" + t);
    if (logo && /^image\/(?:png|jpeg|webp|gif)$/.test(logo[0]) && typeof logo[1] === "string" && logo[1].length <= BOOK_PACK.LOGO_CHARS && /^[A-Za-z0-9+/=]+$/.test(logo[1])) logos[t] = `data:${logo[0]};base64,${logo[1]}`;
  }
  const dates = [...new Set(out.flatMap((n) => [...n.closes.keys()]))].sort().slice(-BOOK_PACK.CLOSES);
  const session = out.reduce((m, n) => (n.rec.s > m ? n.rec.s : m), "") || null;
  return { v: BOOK_PACK.V, status: "ok", market: BOOK_PACK.MARKET, session, dates, names: out.map(({ rec, closes }) => ({ ...rec, c: dates.map((d) => closes.get(d) ?? null) })), absent, logos };
}
