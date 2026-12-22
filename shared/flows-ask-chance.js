import { ODDS_WHY, above, atRead, datesOf, density, horizonOf, inside, oddsModel, quantile, quoted, readsOf, sessionDays, touch } from "./flows-quant-odds.js";
import { boundsOf, rangeAt, wholeRange } from "./flows-odds-bound.js";
import { parseOsi } from "./flows-flowlab.js";
import { smileGate } from "./flows-gate.js";
import { lawCdf } from "./flows-quant-density.js";
import { lawAtSessions } from "./flows-quant-card.js";
import { instantOf } from "./flows-time.js";
import { count, dayOf, fin, kept, pct, price, round, shortDay, strikeOf } from "./flows-ask-kit.js";

export const CHANCE = Object.freeze({ lag: 2, points: 81, edge: 0.004, loose: 0.5, most: 1e7, steady: 5 });

export function modelOf(card, { cardX = null, quote = null, now = null } = {}) {
  const engine = card && card.engine, asOf = dayOf(engine && engine.asOf), day = quote && dayOf(quote.session), px = quote && fin(quote.px);
  const here = day && px > 0 ? { day, px, at: fin(now) ?? instantOf(quote.at) } : null, behind = asOf && here ? sessionDays(asOf, here.day).length : 0;
  const model = oddsModel(card, { smileGate, ...readsOf(cardX), now: here });
  if (behind >= CHANCE.lag && (model.ok || model.today || model.why === "moved")) return { model, why: "The option curves are " + count(behind, "session") + " behind the price." };
  return { model, why: model.ok || model.today ? null : ODDS_WHY[model.why] || ODDS_WHY.none };
}

export const heldDays = (model) => (model && model.today ? [{ expiry: model.today.expiry, s: 0, D: model.today.D }] : []).concat(datesOf(model));

const nearest = (list, day) => list.reduce((b, x) => (b === null || Math.abs(Date.parse(x.expiry) - Date.parse(day)) < Math.abs(Date.parse(b.expiry) - Date.parse(day)) ? x : b), null);
const missed = (model, from, to) => ((model && model.left) || []).filter((q) => q.expiry >= from && q.expiry <= to);

const spans = (report, expiry) => { const d = dayOf(report && report.d), w = String((report && report.when) || ""); return !d ? null : expiry > d || (expiry === d && /pre|before|bmo|open/i.test(w)); };

export function pickDay(model, when = null, { t = "the name", today = null, report = null } = {}) {
  const all = heldDays(model), last = all[all.length - 1] || null, no = (why, x = null) => ({ why, offer: x && { t, exp: x.expiry, dates: all.map((q) => ({ e: q.expiry, n: q.s })) } });
  if (!last) return no("No expiry of " + t + " has a curve that passed its checks.");
  const found = (x) => ({ s: x.s, day: x.expiry, joined: null, today: x.s === 0 || x.expiry === today });
  if (!when) { const h = horizonOf(model, null); return found(h ? { expiry: h.expiry, s: h.s } : last); }
  const one = when.kind === "today" || (when.from === when.to && when.to === today), asked = one ? today : when.from === when.to ? when.to : null;
  if (one) { const x = all.find((q) => q.expiry === today); return x ? found(x) : no("No option of " + t + " with a sound curve expires today.", all[0]); }
  if (when.kind === "report") {
    const before = when.how === "before", d = dayOf(report && report.d), x = !d ? null : before ? all.filter((q) => !spans(report, q.expiry)).pop() : all.find((q) => spans(report, q.expiry));
    return x ? found(x) : no(!d ? "No report date is stored for " + t + "." : "No sound expiry of " + t + (before ? " comes before" : " follows") + " its report of " + shortDay(d) + ".", d ? last : null);
  }
  const end = last.expiry;
  if (when.to < (model.today ? model.today.expiry : model.dates[1] || end)) return no("That date has passed.");
  if (when.from > end) { const bad = missed(model, when.from, when.to)[0]; return no(bad ? "The " + shortDay(bad.expiry) + " curve of " + t + " did not pass its checks; the last that did is " + shortDay(end) + "." : "The stored curves of " + t + " end on " + shortDay(end) + ".", last); }
  const x = nearest(all.filter((q) => q.expiry >= when.from && q.expiry <= when.to), when.aim || when.to);
  if (x) return found(x);
  let s = 0;
  for (let i = 1; i <= model.last; i++) if (model.dates[i] <= when.to && model.dates[i] >= (asked ? model.dates[1] : when.from)) s = i;
  if (!s) return no("No session falls inside those dates.");
  const own = all.find((q) => q.s === s);
  if (own) return found(own);
  const hi = model.knots.find((q) => q.s >= s), lo = model.knots.filter((q) => q.s < s).pop() || null;
  if (above(model, s, model.spot) === null) return no("The curves on either side of " + shortDay(model.dates[s]) + " do not agree, so nothing is read there.", nearest(all, model.dates[s]));
  return { s, day: model.dates[s], joined: [lo ? lo.expiry : null, hi.expiry], today: false };
}

const ok = (v) => fin(v) !== null && v > 0 && v < CHANCE.most;

export function askedOf({ price: K = null, dir = null, move = null, add = null, range = null, touch: met = false, stay = false, base = null } = {}, px, close = null) {
  const side = dir === "below" ? "below" : dir === "above" ? "above" : null, out = { kind: "where", side, lo: null, hi: null, k: null, pct: null, touch: false, stay: false };
  if (range && fin(range.lo) !== null && fin(range.hi) !== null) {
    const f = range.unit === "pct" ? (v) => px * (1 + v) : (v) => v, [lo, hi] = [f(range.lo), f(range.hi)].sort((a, b) => a - b);
    if (!ok(lo) || !ok(hi) || !(hi > lo)) return null;
    return { ...out, kind: range.out === true ? "outside" : "between", lo, hi, pct: range.unit === "pct" ? [range.lo, range.hi].sort((a, b) => a - b) : null };
  }
  const k = ok(K) ? K : fin(add) !== null ? px + add : fin(move) !== null && move > -1 ? (base === "close" && ok(close) ? close : px) * (1 + move) : null;
  if (k === null) return K === null && add === null && move === null ? out : null;
  if (!ok(k)) return null;
  const held = met === true && stay === true && k !== px, way = held && !side ? (k > px ? "below" : "above") : side || (fin(move) !== null && move !== 0 ? (move < 0 ? "below" : "above") : fin(add) ? (add < 0 ? "below" : "above") : null);
  return { ...out, kind: met === true && k !== px ? "touch" : way || "either", side: way, k, pct: ok(K) || fin(move) === null || (way === "below") !== (move < 0) ? null : [move], touch: met === true && k !== px, stay: met === true && stay === true, flat: move === 0 };
}

function aboveIn(model, s, K) {
  const q = quoted(model, s);
  if (!q) return null;
  if (inside(model, s, K)) { const p = above(model, s, K); return p === null ? null : [p, p]; }
  const end = K > q[1] ? q[1] : q[0], p = above(model, s, end);
  return p === null ? null : K > q[1] ? [0, p] : [p, 1];
}

function touchIn(model, s, K) {
  const q = quoted(model, s);
  if (!q) return null;
  if (inside(model, s, K)) { const p = touch(model, s, K); return p === null ? null : [p, p]; }
  const p = touch(model, s, K > q[1] ? q[1] : q[0]);
  return p === null ? null : [0, p];
}

const flip = (p) => p && [1 - p[1], 1 - p[0]];

export function chanceOf(model, s, asked) {
  if (!asked || asked.kind === "where") return null;
  if (asked.kind === "between" || asked.kind === "outside") {
    const a = aboveIn(model, s, asked.lo), b = aboveIn(model, s, asked.hi);
    if (!a || !b) return null;
    const p = [Math.max(0, a[0] - b[1]), Math.max(0, a[1] - b[0])];
    return asked.kind === "between" ? p : flip(p);
  }
  if (asked.kind === "touch") { const p = touchIn(model, s, asked.k); return asked.stay ? flip(p) : p; }
  const p = aboveIn(model, s, asked.k);
  return asked.kind === "below" ? flip(p) : p;
}

export const share = (p) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : pct(p, 0));
export const rest = (p) => (p < 0.01 ? ">99%" : p > 0.99 ? "<1%" : pct(1 - parseInt(share(p), 10) / 100, 0));
const bounds = (p) => wholeRange({ lo: p[0], hi: p[1] });
const point = (p) => share(p[0]) === share(p[1]);

export function chanceText(p) {
  if (!p) return null;
  if (point(p)) return share(p[0]);
  const w = bounds(p);
  return w.lo <= 0 ? "under " + Math.max(1, w.hi) + "%" : w.hi >= 100 ? "over " + Math.min(99, w.lo) + "%" : w.lo + " to " + w.hi + "%";
}

export function chanceWords(text) {
  if (text === null) return null;
  const n = /\d+/.exec(text)[0], a = /^(?:8\d?|11|18)$/.test(n) ? "an " : "a ";
  return text[0] === "<" ? "under a 1% chance" : text[0] === ">" ? "over a 99% chance" : text.startsWith("under ") || text.startsWith("over ") ? text.replace(" ", " " + a) + " chance" : a + text + " chance";
}

export const chanceSaid = (p) => chanceWords(chanceText(p));

const engineRow = (card, expiry) => (Array.isArray(card.engine.expiries) ? card.engine.expiries : []).find((e) => e && e.expiry === expiry) || null;

export function fitOf(card, picked) {
  const rows = (picked.joined ? picked.joined : [picked.day]).filter(Boolean).map((e) => engineRow(card, e)).filter((e) => e && e.smile && Number.isInteger(e.smile.n) && e.smile.n > 0 && fin(e.smile.fitInSpread) !== null);
  if (!rows.length) return null;
  const n = rows.reduce((a, e) => a + e.smile.n, 0), held = rows.reduce((a, e) => a + Math.round(e.smile.n * e.smile.fitInSpread), 0);
  return { n, held, share: held / n, loose: held / n < CHANCE.loose };
}

export const fitSaid = (f) => (f ? f.held + " of " + count(f.n, "quote") + " inside " + (f.n === 1 ? "its spread" : "their spread") : null);

export function quotesAt(model, picked, K, row, t) {
  const day = dayOf(row && row.sessionDate), q = datesOf(model).find((x) => x.s === picked.s);
  if (!day || !q || !(fin(row.px) > 0) || picked.joined || picked.s === 0 || !(K > 0) || !model.ok || day > model.asOf) return null;
  const since = sessionDays(day, model.asOf).length;
  if (since > 1 || (since === 1 && picked.s < CHANCE.steady)) return null;
  const w = wholeRange(rangeAt(boundsOf(row, { ticker: t, parse: parseOsi }), q.expiry, atRead(model, K) ?? (K * row.px) / model.spot, q.D));
  return w && (w.lo > 0 || w.hi < 100) ? { ...w, day: since ? day : null } : null;
}

export const quotesText = (w, below = false) => { const [a, b] = below ? [100 - w.hi, 100 - w.lo] : [w.lo, w.hi]; return a === b ? a + "%" : a + " to " + b + "%"; };

const lawOk = (l) => Boolean(l) && fin(l.grade) >= 1 && Array.isArray(l.knots) && l.knots.length > 0 && l.knots.every((k) => k && fin(k.h) > 0 && Array.isArray(k.edges) && Array.isArray(k.means) && k.edges.length === k.means.length + 1);

export function ownLaw(card, model, s) {
  const law = card.engine.pLaw;
  if (s < 1 || !model.ok || !lawOk(law)) return null;
  const S = model.spot, l = lawAtSessions(law, { sessions: s, hSessions: s, forwardOverSpot: Math.exp(model.lnF[s]) / S, S });
  return l ? (K) => 1 - lawCdf(l, K) : null;
}

export function ownChance(over, asked) {
  if (!over || !asked || asked.kind === "where" || asked.kind === "touch") return null;
  if (asked.kind === "between" || asked.kind === "outside") { const p = over(asked.lo) - over(asked.hi); return asked.kind === "between" ? p : 1 - p; }
  return asked.kind === "below" ? 1 - over(asked.k) : over(asked.k);
}

export const spotAt = (model, s) => (s === 0 && model.today ? Math.exp(model.today.lnF) : model.spot);

export function hillOf(model, s, prices = []) {
  const near = prices.filter(ok), lo = Math.min(quantile(model, s, CHANCE.edge), ...near.map((x) => x * 0.985)), hi = Math.max(quantile(model, s, 1 - CHANCE.edge), ...near.map((x) => x * 1.015));
  return Array.from({ length: CHANCE.points }, (_, i) => { const K = lo * Math.pow(hi / lo, i / (CHANCE.points - 1)); return [round(K, 4), round(above(model, s, K), 5), round((density(model, s, K) || 0) * spotAt(model, s), 5)]; });
}

export function middleOf(model, s, share) {
  if (!(share > 0 && share < 1)) return null;
  const [lo, hi] = [(1 - share) / 2, (1 + share) / 2].map((u) => quantile(model, s, u));
  return lo !== null && hi !== null && inside(model, s, lo) && inside(model, s, hi) ? { lo: round(lo, 2), hi: round(hi, 2) } : null;
}

export const bandOf = (model, s) => [0.05, 0.25, 0.5, 0.75, 0.95].map((u) => { const v = quantile(model, s, u); return v !== null && inside(model, s, v) ? round(v, 4) : null; });

export function byDay(model, asked) {
  return heldDays(model).map((q) => { const p = chanceOf(model, q.s, asked); return { e: q.expiry, n: q.s, p: p && point(p) ? kept((p[0] + p[1]) / 2) : null }; });
}

export function eventSaid(t, a, on, today) {
  const even = a.pct && a.pct.length === 2 && Math.abs(a.pct[0] + a.pct[1]) < 1e-9, by = today ? " today" : (a.stay ? " until " : a.kind === "touch" || (a.pct && a.k !== null && !a.flat) ? " by " : " on ") + on, K = a.k === null ? null : strikeOf(round(a.k, 2)), off = (v) => pct(Math.abs(v), Number.isInteger(round(Math.abs(v) * 100, 6)) ? 0 : 1);
  if (a.kind === "between") return t + (even ? " finishes within \u00b1" + off(a.pct[1]) : " finishes between " + strikeOf(round(a.lo, 2)) + " and " + strikeOf(round(a.hi, 2))) + by;
  if (a.kind === "outside") return t + (even ? " finishes beyond \u00b1" + off(a.pct[1]) : " finishes outside " + strikeOf(round(a.lo, 2)) + " to " + strikeOf(round(a.hi, 2))) + by;
  if (a.kind === "touch") return t + (a.stay ? " stays " + (a.side || "clear of") + " " : " touches ") + K + by;
  if (a.pct && !a.flat) return t + (a.side === "below" ? " loses " : " gains ") + off(a.pct[0]) + " or more" + by;
  return t + " finishes " + (a.side === "below" ? "below " : "above ") + K + by;
}

const words = (text) => text.trim().split(/\s+/).length;
export function pricedSaid(p, loose = false, old = null) { const said = chanceSaid(p); return "Options price" + (old ? "d " : " ") + (loose && !/^(?:under|over)\b| to /.test(said) ? "about " : "") + said; }

const lower = (text) => text[0].toLowerCase() + text.slice(1), brief = (text) => words(text) <= 14;
export const wasOn = (text, more, old) => (more ? text + more.replace(/\.$/, "") + ", on " + old + "." : text + " That was on " + old + ".");

export function chanceLine(p, event, { loose = false, range = null, old = null, more = "" } = {}) {
  const lead = (range ? "Quotes allow" + (old ? "ed " : " ") + chanceWords(range) : pricedSaid(p, loose, old)) + " ", tight = event.replace(/ between (\S+) and (\S+)/, " in $1\u2013$2").replace(/ outside (\S+) to (\S+)/, " outside $1\u2013$2").replace(/ (gains|loses) (\S+) or more/, " $1 over $2");
  const forms = [lead + "that " + event + ".", lead + event + ".", lead + tight + "."], text = forms.find(brief) || forms[2], led = old && forms.map((f) => "On " + old + " " + lower(f)).find(brief);
  return !old ? text + more : led ? led + more : wasOn(text, more, old);
}

