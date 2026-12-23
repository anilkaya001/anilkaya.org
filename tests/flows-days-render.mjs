import assert from "node:assert/strict";
import vm from "node:vm";
import { ANALOGUE, MEASURES, analogue, sessionsOf } from "../shared/flows-quant-analogue.js";
import { fixedUnitDp, formatFixed, formatScaled } from "../shared/flows-display-round.js";
import { smileGate } from "../shared/flows-gate.js";
import { quantile } from "../shared/flows-stats.js";
import { sliceFromSummary } from "../shared/flows-quant-card.js";
import { sliceVolK } from "../shared/flows-quant-smile.js";
import { launch } from "./lib/browser.mjs";
import { CLOSED, DAY0, PAGE, T, answerFor, colour, emitted, file, openName } from "./lib/name-page.mjs";
import { bootUI } from "./lib/ui-boot.mjs";
import { makeRng } from "./truth/rng.mjs";

const SCRIPT = "/assets/js/flows-ticker-days.js", SHEET = "/assets/css/flows-ticker-days.css", BUNDLE = "/assets/js/flows-quant-analogue.bundle.js", FRAME = "/assets/js/flows-lux-sheets.js", NAME = "/assets/js/flows-lux-name.js", BASE = "/assets/css/flows-lux.css";
const ONLY = process.env.DAYS_ONLY ? new RegExp(process.env.DAYS_ONLY) : null, SHOW = process.env.DAYS_SHOW;
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const plain = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v)), same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
const once = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error("planted build did not apply: " + JSON.stringify(from.slice(0, 70)) + " matched " + n + " times"); return src.replace(from, () => to); };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], dayOf = (d) => MONTHS[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);
const pct = (v, dp, plus) => formatFixed(v, { dp, shift: 2, suffix: "%", plus: !!plus }), px = (v, dp) => formatFixed(v, { dp }), many = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const DASH = "\u2014", H = [1, 5, 10], near = (a, b, e) => Math.abs(a - b) <= e;
const F = bootUI().F;
const words = (t) => String(t).split(/(?<=[.!?;]) /).every((x) => x.trim().split(/\s+/).length <= 14);

function middleOf(v) { const s = v.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[n >> 1] : (s[(n >> 1) - 1] + s[n >> 1]) / 2; }

function nameOf(t, over = {}) {
  const card = plain(over.card || emitted("card-" + t)), hist = over.hist === undefined ? emitted("hist-" + t) : over.hist, cardX = over.cardX === undefined ? emitted("card-x-" + t) : over.cardX;
  const rows = card.panels.context.candles, days = rows.map((k) => k[0]), closes = rows.map((k) => k[4]), breaks = new Set((card.panels.context.breaks || []).map((b) => b.date));
  const step = closes.map((c, i) => (i && !breaks.has(days[i]) && !breaks.has(days[i - 1]) ? Math.log(c / closes[i - 1]) : null));
  const typical = (i) => { const v = step.slice(Math.max(0, i - 251), i + 1).filter((r) => r !== null), m = middleOf(v); return 1.4826 * middleOf(v.map((r) => Math.abs(r - m))); };
  const events = (((cardX || {}).earnings || {}).events || []), on = new Map();
  for (const [d, when] of events) {
    if (d < days[0]) continue;
    const i = days.findIndex((x) => x >= d);
    if (i < 0) continue;
    const day = days[i] === d ? i + 1 : i;
    if (when !== "postmarket") on.set(i, d);
    if (when !== "premarket" && day < days.length) on.set(day, d);
  }
  const windows = (n) => { const out = []; for (let i = 0; i + n < days.length; i++) { let whole = true, report = false; for (let k = i; k <= i + n; k++) { if (breaks.has(days[k])) whole = false; if (k > i && on.has(k)) report = true; } if (whole) out.push({ i, from: days[i], to: days[i + n], move: closes[i + n] / closes[i] - 1, report }); } return out; };
  const next = ((cardX || {}).earnings || {}).next, q = analogue(sessionsOf(card, hist && hist.dd ? hist : null));
  return { t, card, hist, cardX, days, closes, breaks, step, typical, on, windows, next: next && Number.isFinite(next.sessions) ? next.sessions : null, q, priced: pricedOf(card), now: typical(days.length - 1) };
}

const separate = (list, n) => { let free = -1, k = 0; for (const w of list) if (w.i >= free) { k++; free = w.i + n; } return k; };

function normal(x) {
  let term = x, sum = x;
  for (let k = 1; k < 400 && Math.abs(term) > 1e-17; k++) { term *= (x * x) / (2 * k + 1); sum += term; }
  return 0.5 + sum * Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
}

function pricedOf(card) {
  const eng = card.engine;
  if (!eng || !Array.isArray(eng.expiries)) return [];
  return eng.expiries.map((e) => {
    const gate = e.smile && e.forward ? smileGate(e.smile) : { state: "none" };
    if (e.sessions < 3 || !(gate.sound || gate.state === "flat")) return null;
    const sl = sliceFromSummary(e), call = (K) => { const k = Math.log(K / sl.F), w = sliceVolK(sl, k) ** 2 * sl.T, r = Math.sqrt(w), d1 = (-k + w / 2) / r; return sl.F * normal(d1) - K * normal(d1 - r); };
    const under = (K) => { const d = sl.F * 2e-5; return 1 + (call(K + d) - call(K - d)) / (2 * d); };
    const at = (u) => { let lo = eng.spot * 0.3, hi = eng.spot * 2.6; for (let i = 0; i < 46; i++) { const m = (lo + hi) / 2; if (under(m) < u) lo = m; else hi = m; } return (lo + hi) / 2; };
    const sd = (at(0.8413) - at(0.1587)) / 2 / eng.spot;
    return { expiry: e.expiry, sessions: e.sessions, sd, hold: under(eng.spot * (1 + sd)) - under(eng.spot * (1 - sd)) };
  }).filter(Boolean);
}
function steepen(e) {
  const th = e.smile.atmIv ** 2 * e.T, k = Math.sqrt(th / 0.0022), b = 0.05 * k, sigma = 0.03 * k;
  e.smile.params = { a: th - b * sigma, b, rho: -0.8, m: 0, sigma };
  e.smile.method = "svi";
  delete e.smile.q;
}
const sameOdds = ([label, fig, note], list, hold) => { const by = (k) => quantile(list.map((w) => Math.abs(w.move)), hold * k); return (label === "The year, same odds" || label === "The year") && [1 - 1e-4, 1, 1 + 1e-4].some((k) => fig === "\u00b1" + pct(by(k), 1)) && (note === undefined || [1 - 1e-4, 1, 1 + 1e-4].some((k) => note === pct(hold * k, 0) + ", market-implied")); };
const tells = (said, v, dp, sign = "") => [1 - 2e-4, 1, 1 + 2e-4].some((k) => said === sign + pct(v * k, dp));
const horizonOf = (list, n) => { const l = list.slice().sort((a, b) => a.sessions - b.sessions); if (!l.length) return null; if (n <= l[0].sessions) return l[0].sd * Math.sqrt(n / l[0].sessions); for (let i = 1; i < l.length; i++) if (n <= l[i].sessions) { const a = l[i - 1], b = l[i], u = (n - a.sessions) / (b.sessions - a.sessions); return Math.sqrt(a.sd ** 2 + u * (b.sd ** 2 - a.sd ** 2)); } const e = l[l.length - 1]; return e.sd * Math.sqrt(n / e.sessions); };
const shownOf = (q) => { const by = new Map(q.cases.map((c) => [c.i, { ...c, counted: true }])); for (const c of q.near) if (!by.has(c.i)) by.set(c.i, c); return [...by.values()].sort((a, b) => a.i - b.i); };

const context = () => { const ctx = { Math, Number, Array, Object, String, Date, JSON, Map, Set, Promise, WeakMap, RegExp, Float64Array }; ctx.globalThis = ctx; vm.createContext(ctx); return ctx; };
const load = (src) => { const ctx = context(); vm.runInContext(src, ctx); return ctx.__DaysTest; };
const PURE = file(SCRIPT), X = nameOf(T);
ok(X.q.status === "ok" && X.q.cases.length >= 8 && X.priced.length >= 3 && X.on.size >= 3, "the dry run's " + T + " has near sessions, priced expiries and reports");

function battery(D) {
  const bad = [], rule = (name, pass) => { if (pass !== true) bad.push(name); }, rng = makeRng("days:words"), q = X.q;
  rule("the page holds the leaf's measures and horizons", same(plain(D.ORDER), MEASURES) && same(plain(D.HORIZONS), ANALOGUE.HORIZONS) && same(D.MEASURES.map((m) => m[0]).slice().sort(), MEASURES.slice().sort()));

  const two = [{ sessions: 20, sd: 0.09 }, { sessions: 5, sd: 0.05 }, { sessions: 8, sd: null }];
  rule("THE PRICED MOVE BETWEEN TWO EXPIRIES grows with their variance, and with time beyond them", [[5, 0.05], [20, 0.09], [10, Math.sqrt(0.0025 + (0.0081 - 0.0025) / 3)], [1, 0.05 * Math.sqrt(1 / 5)], [40, 0.09 * Math.SQRT2]].every(([n, v]) => near(D.impliedAt(two, n), v, 1e-12)) && D.impliedAt([], 5) === null && D.impliedAt(two, 0) === null);
  rule("the sheet opens on the expiry nearest five sessions away", D.opening([{ sessions: 3 }, { sessions: 4 }, { sessions: 9 }]) === 1 && D.opening([{ sessions: 38 }, { sessions: 18 }]) === 1 && D.opening([]) === -1);

  const day = dayOf(q.today.day), v = (over) => plain(D.verdict({ ...q, ...over }, F));
  rule("the heading counts the nearest and says since when", v({}).head === "The " + q.cases.length + " nearest sessions since " + dayOf(q.from) + "." && v({}).lines[0] === "To " + day + ", six or more apart; moves at its typical day, " + pct(Math.expm1(X.now), 1) + ".");
  rule("a short record says how many sessions it has of the hundred it needs", v({ status: "thin", eligible: 41 }).head === "Too few sessions to compare." && v({ status: "thin", eligible: 41 }).lines[0] === "41 of the 100 needed have ten sessions after them.");
  const odd = { ...q.today, scaled: MEASURES.map((_, i) => (i === 3 ? 4 : i === 4 ? -4 : 0.6)), off: MEASURES.map((_, i) => (i === 3 ? 5.2 : i === 4 ? -9.1 : 0.6)) };
  const scale = "typical day, " + pct(Math.expm1(X.now), 1) + ".", sets = (over) => v({ status: "none", today: { ...odd, ...over } }).lines.join(" ");
  rule("WITH NOTHING CLOSE it says so and names what sets the day apart, two measures past the limit told by how far past", v({ status: "none", today: odd }).head === "No session since " + dayOf(q.from) + " is close enough." && sets({}).startsWith("What sets " + day + " apart: its distance from the high.") && sets({ off: odd.off.map((x) => (x === -9.1 ? null : x)) }).startsWith("What sets " + day + " apart: its volatility."));
  rule("and says at whose typical day the picture's moves are drawn, as it does with near ones", sets({}).endsWith(". Moves at its " + scale) && sets({ off: odd.off.map(() => null), scaled: odd.scaled.map(() => null) }) === "Moves at " + day + "\u2019s " + scale);
  rule("a session with a gap behind it is not compared", v({ status: "unread", today: null }).head === "This session cannot be compared.");

  const night = { day: q.today.day, read: 783, named: 0, mine: null }, f = (over, n) => plain(D.finding({ ...q, ...over }, n, F)), found = { finding: { horizon: 5, up: true }, p: 0.031 };
  rule("NO DIFFERENCE IS SAID AS WHAT THE YEAR CAN SHOW, with the night's count beside it", f({}, night).head === "No difference this year can show." && f({}, night).count === "None tonight among 783 names." && f({}, night).p === null && f({}, night).named === false);
  rule("A DIFFERENCE BY ITSELF IS NEVER CALLED A FINDING once the names are read together", f(found, { ...night, named: 2 }).named === false && f(found, { ...night, named: 2 }).head === "A difference by itself, not once 783 names are read together." && f(found, { ...night, named: 2 }).count === "2 tonight among 783 names." && f(found, { ...night, named: 2 }).p === "Chance alone does this 3.1% of the time.");
  rule("with no night's count it says that the other names have not been read", f(found, null).head === "A difference by itself, not yet read against tonight\u2019s other names." && f(found, null).count === null && f({}, null).count === null);
  rule("ANOTHER NIGHT'S COUNT IS NOT TOLD AS TONIGHT'S", f({}, { ...night, day: "2026-01-02" }).count === null && f(found, { ...night, day: "2026-01-02", mine: [5, 1, 0.0001] }).named === false);
  rule("A NAMED DIFFERENCE says its horizon, its side and its chance", (() => { const g = f(found, { ...night, named: 3, mine: [5, 0, 0.0002] }), h1 = f(found, { ...night, named: 1, mine: [1, 1, 0.0002] }); return g.named && g.up === false && g.horizon === 5 && g.head === "The 5 sessions after ran weaker than an ordinary one." && g.p === "Chance alone does this 0.02% of the time." && g.count === "3 tonight among 783 names, this one included." && h1.head === "The session after ran stronger than an ordinary one."; })());
  rule("a short record has no verdict", D.finding({ ...q, status: "none" }, night, F) === null);

  const sample = Array.from({ length: 178 }, () => rng.normal() * 0.02 + 0.003), sorted = sample.slice().sort((a, b) => a - b), mean = sample.reduce((a, b) => a + b, 0) / 178, sd = Math.sqrt(sample.reduce((a, b) => a + (b - mean) ** 2, 0) / 177), at = (u) => sorted[Math.min(177, Math.floor(u * 178))], band = 0.9 * Math.min(sd, (at(0.75) - at(0.25)) / 1.349) * 178 ** -0.2;
  rule("the grey half is a density of every session, by its definition", plain(D.density(sample, -0.09, 0.09, 40)).every(([x, d]) => near(d, sample.reduce((a, s) => a + Math.exp(-0.5 * ((x - s) / band) ** 2), 0) / (178 * band * Math.sqrt(2 * Math.PI)), 1e-9)));
  const pts = Array.from({ length: 60 }, () => ({ y: rng.uniform() * 90 })), placed = plain(D.swarm(pts, 3));
  rule("NO DOT HIDES ANOTHER, and each stands as near its axis as it can", placed.length === 60 && placed.every((a, i) => placed.every((b, j) => i === j || Math.abs(a.off - b.off) > 5.9 || Math.abs(a.y - b.y) >= 6 - 1e-9) && (a.off === 0 || placed.some((b) => near(b.off, a.off - 6, 1e-9) && Math.abs(b.y - a.y) < 6))));

  const moved = [...X.on].sort((a, b) => a[0] - b[0]).map(([i, d]) => ({ on: X.days[i], said: d })), ahead = (days, i, list) => { const r = list.map((m) => [days.indexOf(m.on) - i, m]).filter(([k]) => k > 0 && k <= 10).sort((a, b) => a[0] - b[0])[0]; return r ? { after: r[0], on: r[1].on, said: r[1].said } : null; };
  const seen = { ...q, cases: plain(D.marked(q.cases, X.days, moved, ahead)), near: plain(D.marked(q.near, X.days, moved, ahead)) }, G = D.halves(seen, X.priced, { width: 800, height: 520 }), shown = shownOf(q);
  const y = (m) => G.y1 - ((m - G.lo) / (G.hi - G.lo)) * (G.y1 - G.y0);
  rule("EVERY NEAR SESSION STANDS AT WHAT FOLLOWED IT, at today's typical day, at every horizon", G.cols.every((c, j) => c.dots.length === shown.length && c.dots.every((d) => { const s = shown[d.k], m = Math.expm1(Math.log(X.closes[s.i + H[j]] / X.closes[s.i]) / X.typical(s.i) * X.now); return near(d.y, y(m), 1e-6) && d.x < c.x && d.counted === (s.counted === true); })));
  rule("a dot is ringed only when a report fell inside its own horizon", G.cols.every((c, j) => c.dots.every((d) => { const s = shown[d.k]; let hit = false; for (let k = 1; k <= H[j]; k++) if (X.on.has(s.i + k)) hit = true; return d.report === hit; })) && G.cols[2].dots.some((d) => d.report));
  const all = X.days.map((_, i) => i).filter((i) => i >= X.days.indexOf(q.from) && i + 10 < X.days.length);
  rule("THE GREY TICK IS THE MIDDLE OF EVERY SESSION, and the grey half ends where the year does", all.length === q.eligible && G.cols.every((c, j) => { const m = all.map((i) => Math.expm1(Math.log(X.closes[i + H[j]] / X.closes[i]) / X.typical(i) * X.now)), ys = c.year.map((p) => p[1]); return near(c.usual, middleOf(m), 1e-9) && near(Math.max(...ys), y(Math.min(...m)), 1e-6) && near(Math.min(...ys), y(Math.max(...m)), 1e-6) && c.year.every((p) => p[0] >= c.x - 1e-9 && p[0] <= c.x + c.half + 1e-9); }));
  rule("EVERY SESSION OF THE YEAR IS ONE LINE AT ITS OWN MOVE, as long as the year is dense there, lit exactly when it went past the priced move", G.cols.every((c, j) => { const m = all.map((i) => Math.expm1(Math.log(X.closes[i + H[j]] / X.closes[i]) / X.typical(i) * X.now)), jaw = horizonOf(X.priced, H[j]), a = Math.min(...m), b = Math.max(...m), d = plain(D.density(m, a, b)), high = Math.max(...d.map((p) => p[1])), at = (u) => { const k = Math.min(d.length - 2, Math.floor((u - a) / (b - a) * (d.length - 1))), f = (u - d[k][0]) / (d[k + 1][0] - d[k][0]); return d[k][1] * (1 - f) + d[k + 1][1] * f; }; return c.each.length === m.length && c.each.every((e, k) => near(e.v, m[k], 1e-9) && near(e.y, y(m[k]), 1e-6) && near(e.w, at(m[k]) / high * c.half, 1e-6) && e.out === Math.abs(m[k]) > jaw) && c.each.some((e) => e.out) && c.each.some((e) => !e.out); }));
  const alone = (() => { try { return D.halves({ ...seen, cases: [], near: seen.near.map((c) => ({ ...c, counted: false })), middle: undefined }, X.priced, { width: 800, height: 520 }); } catch { return null; } })();
  rule("with no near session the year takes the room the other half would have", alone !== null && alone.cols.every((c, j) => c.half > 1.5 * G.cols[j].half && c.x < G.cols[j].x && c.x + c.half + 8 < (alone.cols[j + 1] ? alone.cols[j + 1].x - 24 : 801) && c.dots.every((d) => !d.counted && d.x < c.x)));
  rule("the brackets are the priced move at that horizon", G.cols.every((c, j) => near(c.implied, horizonOf(X.priced, H[j]), 1e-9)));
  rule("every step of the scale is one, two or five", [0.003, 0.011, 0.04, 0.07, 0.6].map((s) => Number(D.niceStep(s).toPrecision(6))).join() === "0.005,0.02,0.05,0.1,1" && plain(G.ticks).every((t) => near(t / G.step, Math.round(t / G.step), 1e-9)));

  const W5 = X.windows(5).map((w) => ({ ...w, at: w.i + 5 })), L = D.yearLine(W5, 0.03, { width: 600, height: 140 });
  rule("the year's line places every window in time and size, and its band is the priced move", near(L.y(0.03), L.up, 1e-9) && near(L.y(-0.03), L.down, 1e-9) && near(L.x(W5[0].at), 1.5, 1e-9) && near(L.x(W5[W5.length - 1].at), 598.5, 1e-9) && L.runs.flat().length === W5.length && L.beyond === W5.filter((w) => Math.abs(w.move) > 0.03).length && L.most.move === Math.max(...W5.map((w) => w.move)) && L.least.move === Math.min(...W5.map((w) => w.move)));
  rule("a stretch with a report inside is marked once", (() => { let n = 0; W5.forEach((w, i) => { if (w.report && !(i && W5[i - 1].report && W5[i - 1].at === w.at - 1)) n++; }); return n > 0 && L.held.length === n; })());
  const torn = W5.filter((_, i) => i < 90 || i > 99);
  rule("no line is drawn over windows that are missing", D.yearLine(torn, 0.03, { width: 600, height: 140 }).runs.length === 2);
  rule("the names of the months never touch", L.months.every((m, i) => !i || m.x - L.months[i - 1].x >= 33));
  const label = (w) => D.berth(L, w, 38, 0, 600), free = (w) => { const b = label(w); if (!b) return true; const x0 = b.anchor === "start" ? b.x : b.x - 38, x1 = x0 + 38; return x0 >= 0 && x1 <= 600 && !W5.some((p, i) => { if (!i || p.at !== W5[i - 1].at + 1) return false; const a = [L.x(W5[i - 1].at), L.y(W5[i - 1].move)], c = [L.x(p.at), L.y(p.move)]; return c[0] > x0 && a[0] < x1 && Math.max(a[1], c[1]) > b.y - 9 && Math.min(a[1], c[1]) < b.y + 2; }); };
  rule("a figure on the line never lies on it", W5.every(free) && W5.some((w) => label(w)));

  const c = q.cases[0], said = D.spoken(c, F);
  rule("a near session is read out with what followed it", said === dayOf(c.day) + ": " + pct(c.change[0], 1, true) + " after one session, " + pct(c.change[1], 1, true) + " after 5 sessions and " + pct(c.change[2], 1, true) + " after 10 sessions." && D.spoken({ ...c, report: { said: "2026-04-29" } }, F) === said + " It crosses the Apr 29 report.");
  rule("WHY A NEAR SESSION IS NOT COUNTED is its own reason", D.aside({ far: 0.414, counted: true }, F) === "0.41 \u00d7 the usual distance" && D.aside({ far: 1.02, counted: false, why: "far" }, F) === "1.02 \u00d7 the usual distance, too far to count" && D.aside({ far: 0.3, counted: false, why: "beside" }, F) === "0.30 \u00d7 the usual distance, beside a counted one");
  rule("a window is read out with its days, its move and its side of the priced one", D.window1({ from: "2026-04-01", to: "2026-04-09", move: 0.052, report: true }, 0.05, F) === "Apr 1 to Apr 9: +5.2%, beyond, with a report." && D.window1({ from: "2026-04-01", to: "2026-04-09", move: -0.05, report: false }, 0.05, F) === "Apr 1 to Apr 9: \u22125.0%, inside.");
  const flows = ["gamma", "premium", "putcall"];
  rule("a name without its options history says which kind of without", D.lack({ left: [] }, null, F) === null && D.lack({ left: flows.slice(1) }, null, F) === null && D.lack({ left: flows }, { failed: true }, F).again === true && /could not be read/.test(D.lack({ left: flows }, { failed: true }, F).text) && D.lack({ left: flows }, { off: "2026-08-20" }, F).text === "Its options history ends Aug 20, so prices alone are compared." && D.lack({ left: flows }, { status: "absent" }, F).again === false && /No options history is on record/.test(D.lack({ left: flows }, { status: "absent" }, F).text));
  rule("a measure's place on its track is held to the track", D.place(0) === 0.5 && D.place(9) === 1 && D.place(-9) === 0 && near(D.place(1), 0.625, 1e-12));
  const told = [v({}), v({ status: "thin", eligible: 41 }), v({ status: "none", today: odd }), v({ status: "unread", today: null })].flatMap((x) => [x.head, ...x.lines]).concat([f({}, night), f(found, night), f(found, null), f(found, { ...night, named: 3, mine: [5, 0, 0.0002] })].flatMap((x) => [x.head, x.count, x.p].filter(Boolean)), [{ failed: true }, { off: "2026-08-20" }, null].map((h) => D.lack({ left: flows }, h, F).text));
  rule("no sentence runs past fourteen words", told.every(words));
  return bad;
}
{
  const bad = battery(load(PURE));
  assert.deepEqual(bad, [], "the page's own reading breaks a rule: " + bad.join(" | "));
  checks += 36;
}
for (const [name, from, to] of [
  ["a priced move laid between expiries in a straight line", "return Math.sqrt(a.sd * a.sd * (1 - u) + b.sd * b.sd * u);", "return a.sd * (1 - u) + b.sd * u;"],
  ["the first expiry's move told for every horizon", "if (!a || b.sessions === n) return b.sd * Math.sqrt(n / b.sessions);", "if (!a || b.sessions === n) return b.sd;"],
  ["the sheet opened on the nearest expiry", "Math.abs(e.sessions - WANT) < Math.abs(list[b].sessions - WANT)", "e.sessions < list[b].sessions"],
  ["A DIFFERENCE BY ITSELF CALLED A FINDING", 'if (q.finding) return { named: false, head: read ? "A difference by itself, not once "', 'if (q.finding) return { named: true, up: q.finding.up, horizon: q.finding.horizon, head: read ? "A difference by itself, not once "'],
  ["LAST NIGHT'S COUNT TOLD AS TONIGHT'S", "const read = night && night.day === q.today.day && night.read > 0 ? night : null", "const read = night && night.read > 0 ? night : null"],
  ["no difference told as a fact about the name", '"No difference this year can show."', '"No different from any other day."'],
  ["a near session beside a counted one told as too far", 'beside: ", beside a counted one"', 'beside: ", too far to count"'],
  ["what followed drawn at its own typical day", "const t = q.typical, move = (v) => Math.expm1(v * t)", "const t = q.cases[0].typical, move = (v) => Math.expm1(v * t)"],
  ["a report ten sessions on ringed at one", "shown[i].report.after <= n)", "shown[i].report.after <= 10)"],
  ["the mean of the year told as its middle", "usual: m % 2 ? sorted[m >> 1] : (sorted[(m >> 1) - 1] + sorted[m >> 1]) / 2", "usual: sorted.reduce((p, r) => p + r, 0) / m"],
  ["dots laid over each other", "while (kept.some((k) => Math.abs(k.off - off) < 1e-9 && Math.abs(k.y - p.y) < 2 * r)) off += 2 * r;", ""],
  ["the grey half drawn with a bandwidth of its own", "h = 0.9 * Math.min(sd, iqr > 0 ? iqr : sd) * v.length ** -0.2 || 0.1", "h = 0.4 * Math.min(sd, iqr > 0 ? iqr : sd) * v.length ** -0.2 || 0.1"],
  ["a line drawn across missing windows", "if (r && w.at === r[r.length - 1].at + 1) r.push(w); else runs.push([w]);", "if (r) r.push(w); else runs.push([w]);"],
  ["a figure laid over the line", "&& !hit(s[2])).map(", ").map("],
  ["the band drawn at the largest window", "up: y(sd), down: y(-sd)", "up: y(top), down: y(low)"],
  ["the report a window crossed left out when it is read out", '(c.report ? " It crosses the " + F.day(c.report.said) + " report." : "")', '""'],
  ["a failed history told as none on record", "if (hist && hist.failed) return", "if (hist && hist.never) return"],
  ["what sets the day apart taken from the first measure", "Math.abs(v) > Math.abs(off[best])", "false"],
  ["WHAT SETS THE DAY APART READ OFF SCORES HELD AT FOUR, where two tie", "const off = q.today.off;", "const off = q.today.scaled;"],
  ["the year lit past the first horizon's priced move at every one", "Math.abs(v) > jaws[j] })", "Math.abs(v) > jaws[0] })"],
  ["a session of the year missing from its half", "each: own.map((v) =>", "each: own.slice(1).map((v) =>"],
  ["half a picture left empty when nothing is near", "const lone = !q.cases.length, jaws", "const lone = false, jaws"],
]) {
  let bad;
  try { bad = battery(load(once(PURE, from, to))); } catch (e) { if (/planted build/.test(e.message)) throw e; bad = ["it threw: " + e.message]; }
  assert.ok(bad.length > 0 && !/^it threw/.test(bad[0]), `PLANTED, ${name}: ${bad[0] || "no rule caught it"}`);
  if (SHOW) console.log("  planted " + name + ": " + bad[0]);
  planted++;
}
{
  const css = file(SHEET);
  ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|!important/.test(css) && !/\/\*/.test(css) && !/#[0-9a-fA-F]{6}\b/.test(PURE), "THE SHEET AND THE SCRIPT hold no colour literal, no comment and nothing forced");
  ok(/<i hidden data-defer="days" data-src="[^"]+flows-quant-analogue\.bundle\.js\?v=\d+"><\/i>\s*<i hidden data-defer="days" data-src="[^"]+flows-ticker-days\.js\?v=\d+" data-css="[^"]+flows-ticker-days\.css\?v=\d+" id="ftDays"><\/i>/.test(PAGE) && !/<script[^>]+(flows-ticker-days|analogue)/.test(PAGE), "THE PAGE declares the comparison's own group, its reader before it, and ships no script for it");
}

const READ = (rgbOf) => {
  const m = document.getElementById("m-days");
  if (!m) return null;
  const rgb = new Function("return " + rgbOf)(), all = (s, n = m) => [...n.querySelectorAll(s)], flat = (n) => (n ? n.textContent.replace(/\s+/g, " ").trim() : null), num = (n, a) => Number(n.getAttribute(a)), vis = (n) => n.getClientRects().length > 0 && n.getBoundingClientRect().width > 1.5 && !n.closest(".visually-hidden");
  const lum = (c) => c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const box = m.querySelector(".ls-b") || m, r = m.getBoundingClientRect(), pic = m.querySelector(".dy-pic svg"), win = m.querySelector(".dy-win"), line = m.querySelector(".dy-wpic svg"), text = (svg) => (svg ? all("text", svg).map((t) => ({ t: t.textContent, x: num(t, "x"), y: num(t, "y"), c: t.getAttribute("class"), a: t.getAttribute("text-anchor") })) : []);
  const inks = all("*").filter((n) => vis(n) && !n.closest("svg") && [...n.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim())), ground = getComputedStyle(document.querySelector(".ft-sheet") || m).backgroundColor, under = rgb(ground), lit = lum(under);
  const scroller = m.closest(".ft-sheet-b");
  return {
    say: flat(m.querySelector(".ls-say")), title: (m.querySelector(".ls-say") || {}).title || "", h2: flat(m.querySelector("h2")), tabs: all(".ls-tools .ui-seg button").map(flat), on: flat(m.querySelector('.ls-tools .ui-seg [aria-selected="true"]')), none: all(".ls-none").filter(vis).map(flat),
    figs: all(".ls-figs > div").map((d) => [...d.children].map(flat)), soon: Boolean(m.querySelector(".dy-soon")), head: flat(m.querySelector(".dy-fill .ls-ph h3")), sub: flat(m.querySelector(".dy-fill .ls-ph span")), keys: all(".dy-k").map(flat),
    pic: pic ? { W: pic.viewBox.baseVal.width, H: pic.viewBox.baseVal.height, label: pic.getAttribute("aria-label"), texts: text(pic), axis: all(".dy-axis", pic).map((p) => Number(/^M([\d.]+)/.exec(p.getAttribute("d"))[1])), lines: ((v) => [0, 1, 2].map((j) => ({ quiet: v[2 * j], lit: v[2 * j + 1] })))(all(".dy-year", pic).map((p) => [...(p.getAttribute("d") || "").matchAll(/M[-\d.]+ ([-\d.]+)h/g)].map((q) => Number(q[1])))), dots: all(".dy-dot", pic).map((d) => ({ k: Number(d.dataset.k), x: num(d, "cx"), y: num(d, "cy"), counted: d.dataset.counted === "1", report: d.dataset.report === "1", o: d.getAttribute("fill-opacity"), dim: d.hasAttribute("data-dim"), fill: getComputedStyle(d).fill, stroke: getComputedStyle(d).stroke })), usual: all(".dy-usual", pic).map((p) => Number(/^M[\d.]+ ([\d.]+)/.exec(p.getAttribute("d"))[1])), jaw: all(".dy-jaw", pic).map((p) => { const q = /^M[\d.]+ ([\d.]+)h6V([\d.]+)h-6$/.exec(p.getAttribute("d")); return [Number(q[1]), Number(q[2])]; }), lit: pic.querySelector(".dy-lit").childElementCount } : null,
    near: all(".dy-near").map((b) => ({ day: b.querySelector("b").firstChild.textContent, report: flat(b.querySelector("em")), far: flat(b.querySelector("span")), move: flat(b.querySelector("i")), on: b.getAttribute("aria-pressed"), counted: b.dataset.counted, h: b.getBoundingClientRect().height })),
    table: all(".dy-out tbody tr").map((t) => { const track = t.querySelector(".dy-track").getBoundingClientRect(), c = t.querySelector(".dy-chance").getBoundingClientRect(), a = t.querySelector(".dy-at").getBoundingClientRect(); return { cells: [...t.children].map(flat), tone: t.querySelector("b").dataset.tone || null, from: (c.left - track.left) / track.width, to: (c.right - track.left) / track.width, at: (a.left + a.width / 2 - track.left) / track.width }; }), find: flat(m.querySelector(".dy-find")), named: Boolean(m.querySelector('.dy-find[data-named="1"]')),
    sizes: all(".dy-fill .visually-hidden tbody tr").map((t) => [...t.children].map(flat)),
    state: { days: all(".dy-state thead th").map(flat), rows: all(".dy-state tbody tr").map((t) => { const track = t.querySelector(".dy-track").getBoundingClientRect(), at = (s) => { const n = t.querySelector(s); if (!n) return null; const b = n.getBoundingClientRect(); return (b.left + b.width / 2 - track.left) / track.width; }; return { name: flat(t.querySelector("th")), now: flat(t.children[2]), then: flat(t.children[3]), a: at(".dy-at"), b: at(".dy-then") }; }), note: flat(m.querySelector(".dy-state .ls-key")), again: Boolean(m.querySelector(".dy-state .ui-more")) },
    win: win && !win.hidden && line ? { head: flat(win.querySelector("h3")), sub: flat(win.querySelector(".ls-ph span")), W: line.viewBox.baseVal.width, H: line.viewBox.baseVal.height, texts: text(line), band: [num(line.querySelector(".dy-band"), "y"), num(line.querySelector(".dy-band"), "height")], line: all(".dy-in", line).flatMap((p) => [...p.getAttribute("d").matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((q) => [Number(q[1]), Number(q[2])])), held: all(".dy-held", line).length } : null,
    down: scroller ? scroller.scrollHeight - scroller.clientHeight : 0, side: Math.max(box.scrollWidth - box.clientWidth, scroller ? scroller.scrollWidth - scroller.clientWidth : 0, document.documentElement.scrollWidth - innerWidth),
    out: inks.filter((n) => { const b = n.getBoundingClientRect(); return b.width && (b.left < r.left - 0.6 || b.right > r.right + 0.6); }).map((n) => flat(n).slice(0, 40)), cut: all("*").filter((n) => vis(n) && !n.closest("svg") && n.scrollWidth > n.clientWidth + 1 && /hidden|clip/.test(getComputedStyle(n).overflowX) && !n.matches(".ui-seg, .ls-tools")).map((n) => (n.className || n.tagName) + ": " + flat(n).slice(0, 40)),
    faint: inks.map((n) => [flat(n).slice(0, 30), (lum(rgb(getComputedStyle(n).color, ground)) + 0.05) / (lit + 0.05)]).filter((x) => x[1] < 4.5), html: all("img, script, iframe").length, busy: m.hasAttribute("data-dressing"), focus: m.contains(document.activeElement) || Boolean(scroller && scroller.closest(".ft-sheet").contains(document.activeElement)),
  };
};
const read = (w) => w.page.evaluate(READ, colour);
const press = async (w) => { await w.page.evaluate(() => { const b = document.querySelector('.ft-dock-b[data-mod="m-days"]'); if (b) b.click(); }); };
const painted = (w, most) => w.until(() => { const m = document.getElementById("m-days"); return Boolean(m && !m.hasAttribute("data-dressing") && m.querySelector('.ls-b[data-sheet="days"]') && !m.querySelector(".ls-load") && m.querySelector(".ls-figs, .ls-none")); }, null, most);
const open = async (w, o = {}) => { await w.until(() => Boolean(document.querySelector('.ft-dock-b[data-mod="m-days"]'))); await press(w); const done = await painted(w); await w.run(o.wait || 900, 150); return done; };
const nightOf = (over = {}) => ({ day: DAY0, q: 0.1, names: 82, read: 76, chance: 5, named: 0, mine: null, ...over });
const api = (o = {}) => async (r, q, W) => {
  if (r === "relations") return o.relations ? o.relations(q, W) : { body: answerFor("SYA101", null, { days: o.night === undefined ? nightOf() : o.night }) };
  if (r === "card" && o.card) return { body: o.card };
  if (r === "card-x" && o.cardX !== undefined) return { body: o.cardX };
  if (r === "hist" && o.hist !== undefined) return typeof o.hist === "function" ? o.hist(q, W) : { body: o.hist };
  return null;
};

function sheetRules(rule, g, x, where, o = {}) {
  if (!g) { rule(where + "the sheet is drawn", false); return; }
  const { q } = x, e = x.priced.find((p) => dayOf(p.expiry) === g.on) || x.priced[0], pick = x.priced.reduce((b, p) => (Math.abs(p.sessions - 5) < Math.abs(b.sessions - 5) ? p : b), x.priced[0]);
  if (e) {
    const list = x.windows(e.sessions), into = list.filter((w) => Math.abs(w.move) <= e.sd), held = list.filter((w) => w.report), share = pct(into.length / list.length, 0), day = dayOf(e.expiry), m = /^Options price \u00b1(\S+) from (\w+ \d+) to (\w+ \d+)\. The year stayed inside (\S+) of the time\.$/.exec(g.say) || (o.short && /^Priced \u00b1(\S+), (\w+ \d+) to (\w+ \d+); the year held (\S+)\.$/.exec(g.say));
    if (!o.told) rule(where + "THE FIRST LINE IS WHAT OPTIONS PRICE AGAINST WHAT THE YEAR DID, both by another count, from the close they were priced at", Boolean(m) && tells(m[1], e.sd, 1) && m[2] === dayOf(x.days[x.days.length - 1]) && m[3] === day && m[4] === share);
    if (!o.kept) rule(where + "it opens on the expiry nearest five sessions away, beside every other priced one", x.priced.length < 2 || (g.on === dayOf(pick.expiry) && g.tabs.join() === x.priced.slice(0, 8).map((p) => dayOf(p.expiry)).join()));
    const soon = x.next !== null && x.next <= e.sessions;
    rule(where + "THE YEAR'S OWN MOVE AT THE ODDS OPTIONS PRICE stands beside the priced one, and the odds are that expiry's own", Boolean(g.figs[1]) && sameOdds(g.figs[1], list, e.hold));
    rule(where + "THE COUNT OF WINDOWS, the separate ones among them and those with a report are what a direct count gives", g.figs.length === 3 && same([g.figs[0], g.figs[2]], [["Windows inside", into.length + " of " + list.length, separate(list, e.sessions) + " separate at most"], ["With a report", held.length ? held.filter((w) => Math.abs(w.move) <= e.sd).length + " of " + held.length : DASH, soon ? "one before " + day : held.length ? "stayed inside" : "none in the year"]]) && g.soon === soon);
    if (g.win) {
      const mid = g.win.band[0] + g.win.band[1] / 2, unit = g.win.band[1] / 2 / e.sd, step = (g.win.W - 3) / Math.max(1, list[list.length - 1].i - list[0].i);
      rule(where + "EVERY WINDOW OF THE YEAR IS DRAWN at its own day and size, on the priced band", g.win.line.length === list.length && list.every((w, i) => near(g.win.line[i][1], mid - w.move * unit, 0.35) && near(g.win.line[i][0], 1.5 + (w.i - list[0].i) * step, 0.35)) && g.win.held === list.filter((w, i) => w.report && !(i && list[i - 1].report && list[i - 1].i === w.i - 1)).length);
      if (!o.bareLine) rule(where + "and says what is lit", g.win.head === "Every " + e.sessions + "-session window" && tells(/^lit beyond \u00b1(\S+?)(,|$)/.exec(g.win.sub)[1], e.sd, 1) && /a report inside$/.test(g.win.sub) === held.length > 0);
    } else if (!o.noLine) rule(where + "the year's line is drawn", false);
  } else rule(where + "with nothing priced it says so, and leads with the comparison", g.none.some((n) => n === "No fitted expiry on this card, so nothing is priced against its year.") && g.tabs.length === 0 && !g.win);

  if (q.year) {
    const D = load(PURE), told = plain(D.verdict(q, F)), shown = shownOf(q), P = g.pic, move = (i, n) => Math.expm1(Math.log(x.closes[i + n] / x.closes[i]) / x.typical(i) * x.now);
    rule(where + "its heading is the comparison's", g.head + "." === told.head && g.sub === told.lines.join(" "));
    const ticks = P.texts.filter((t) => t.a === "end" && /^[+\u2212]?\d+(\.\d)?%$/.test(t.t) && t.x < 60).map((t) => [(t.t[0] === "\u2212" ? -1 : 1) * parseFloat(t.t.replace(/[+\u2212%]/g, "")) / 100, t.y - 4]), a = ticks[0], b = ticks[ticks.length - 1], y = (v) => a[1] + ((v - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
    rule(where + "EACH NEAR SESSION'S DOT IS READ OFF THE SCALE at the move that followed it", ticks.length >= 3 && P.dots.length === 3 * shown.length && [0, 1, 2].every((j) => shown.every((s, k) => P.dots.some((d) => d.k === k && d.x < P.axis[j] && d.x > (j ? P.axis[j - 1] : 0) && near(d.y, y(move(s.i, H[j])), 0.9)))));
    rule(where + "THE YEAR'S LINES ARE READ OFF THE SAME SCALE, one a session, the ones past the priced move lit", [0, 1, 2].every((j) => { const m = x.days.map((_, i) => i).filter((i) => i >= x.days.indexOf(q.from) && i + 10 < x.days.length).map((i) => move(i, H[j])), jaw = horizonOf(x.priced, H[j]), out = (v) => jaw !== null && Math.abs(v) > jaw, sorted = (v) => v.map((u) => y(u)).sort((p, r) => p - r), like = (got, want) => got.length === want.length && got.slice().sort((p, r) => p - r).every((v, i) => near(v, want[i], 1.2)); return like(P.lines[j].quiet, sorted(m.filter((v) => !out(v)))) && like(P.lines[j].lit, sorted(m.filter(out))); }));
    rule(where + "counted ones are filled, brighter when nearer, and the others hollow", P.dots.every((d) => { const s = shown[d.k]; return d.counted === (s.counted === true) && (d.counted ? near(Number(d.o), 0.3 + 0.7 * s.weight, 0.051) && d.fill !== "none" : d.fill === "none"); }) && new Set(P.dots.filter((d) => d.counted).map((d) => d.o)).size > 1);
    rule(where + "a ring marks a report inside the horizon", [0, 1, 2].every((j) => P.dots.filter((d) => d.x < P.axis[j] && d.x > (j ? P.axis[j - 1] : 0)).every((d) => { let hit = false; for (let k = 1; k <= H[j]; k++) if (x.on.has(shown[d.k].i + k)) hit = true; return d.report === hit; })));
    const usual = H.map((n) => middleOf(x.days.map((_, i) => i).filter((i) => i >= x.days.indexOf(q.from) && i + 10 < x.days.length).map((i) => move(i, n)))), im = H.map((n) => horizonOf(x.priced, n)), over = (j, cls) => P.texts.filter((t) => t.y === 31 && t.c === cls && t.x > P.axis[j] - 40 && t.x < P.axis[j] + (P.axis[1] - P.axis[0]) * 0.55).map((t) => t.t);
    rule(where + "THE MIDDLES STAND OVER THEIR HALVES as figures and as ticks", [0, 1, 2].every((j) => over(j, "lx-tx-3").includes(pct(usual[j], 1, true)) && near(P.usual[j], y(usual[j]), 0.9) && (q.middle ? over(j, "lx-tx-1").includes(pct(Math.expm1(q.middle[H[j]] * x.now), 1, true)) : over(j, "lx-tx-1").length === 0)));
    rule(where + "the brackets are the priced move at each horizon", x.priced.length ? P.jaw.length === 3 && [0, 1, 2].every((j) => near(P.jaw[j][0], y(im[j]), 1) && near(P.jaw[j][1], y(-im[j]), 1) && (!over(j, "dy-tx-ice").length || tells(over(j, "dy-tx-ice")[0].slice(1), im[j], 1))) : P.jaw.length === 0);
    rule(where + "a reader who cannot see the picture has its figures", g.sizes.length === 3 && g.sizes.every((c, j) => c[0] === "+" + H[j] && c[1] === (q.middle ? pct(Math.expm1(q.middle[H[j]] * x.now), 1, true) : DASH) && c[2] === pct(usual[j], 1, true) && (im[j] === null ? c[3] === DASH : tells(c[3].slice(1), im[j], 1))) && P.label === "What followed the " + q.cases.length + " nearest sessions and every session of the year, one, five and ten sessions on");
    rule(where + "THE THREE NEAREST ARE THE TRUE NEAREST, each with its distance, its reason and its day", g.near.length === 3 && q.near.every((c, i) => { const v = g.near[i]; let r = null; for (let k = 1; k <= 10 && !r; k++) if (x.on.has(c.i + k)) r = x.on.get(c.i + k); return v.day === dayOf(c.day) && v.far === px(c.far, 2) + " \u00d7 the usual distance" + (c.counted ? "" : c.why === "beside" ? ", beside a counted one" : ", too far to count") && v.move === pct(x.closes[c.i] / x.closes[c.i - 1] - 1, 1, true) + " that day" && v.report === (r ? "report " + dayOf(r) : null); }));
    rule(where + "the key names what is drawn and nothing else", same(g.keys, [q.cases.length ? q.cases.length + " nearest, brighter when nearer" : null, "all " + q.eligible + " since " + dayOf(q.from), x.priced.length ? "priced move, lit beyond" : null, shown.some((s) => !s.counted) ? "near, not counted" : null, shown.some((s) => { for (let k = 1; k <= 10; k++) if (x.on.has(s.i + k)) return true; return false; }) ? "a report fell inside" : null].filter(Boolean)));
    if (q.status === "ok") {
      const f = plain(D.finding(q, o.night === undefined ? nightOf() : o.night, F));
      rule(where + "HOW OFTEN THE NEAREST DID BETTER stands on the band that chance alone fills", g.table.length === 3 && g.table.every((t, j) => { const [lo, hi] = q.band[j].map((v) => Math.max(0, Math.min(1, v))), named = f.named && f.horizon === H[j]; return same(t.cells, ["+" + H[j], pct(q.beat[j], 0), pct(lo, 0) + " to " + pct(hi, 0), px(q.worth[j], 1)]) && near(t.from, lo, 0.012) && near(t.to, hi, 0.012) && near(t.at, q.beat[j], 0.012) && t.tone === (named ? (f.up ? "up" : "down") : null); }));
      rule(where + "WHAT IT AMOUNTS TO IS SAID, with the night's count", g.find === [f.head, f.p, f.count].filter(Boolean).join(" ") && g.named === f.named);
    } else rule(where + "with nothing close enough there is no test", g.table.length === 0 && g.find === null);
    const first = q.near[0], at = (n, i) => { const k = x.closes; return k[i] / k[i - n] - 1; }, vol = (i) => { const v = Array.from({ length: 21 }, (_, k) => x.step[i - k]), m = v.reduce((p, c) => p + c, 0) / 21; return Math.sqrt(v.reduce((p, c) => p + (c - m) ** 2, 0) / 20 * 252); }, high = (i) => x.closes[i] / Math.max(...x.closes.slice(i - 62, i + 1)) - 1, last = x.days.length - 1;
    const five = (i) => [pct(at(1, i), 1, true), pct(at(5, i), 1, true), pct(at(21, i), 1, true), pct(high(i), 1, true), pct(vol(i), 0)];
    rule(where + "THE TWO DAYS ARE COMPARED IN THEIR OWN FIGURES, today's and the nearest's", g.state.days[1] === dayOf(q.today.day) && g.state.days[2] === dayOf(first.day) && same(g.state.rows.slice(0, 5).map((r) => r.now), five(last)) && same(g.state.rows.slice(0, 5).map((r) => r.then), five(first.i)) && g.state.rows.map((r) => r.name).slice(0, 5).join() === "1-session move,5-session move,21-session move,From its 63-session high,21-session volatility");
    const H0 = x.hist, on = (d) => { const z = Date.parse(H0.d0 + "T00:00:00Z"); return H0.dd.findIndex((n) => new Date(z + n * 864e5).toISOString().slice(0, 10) === d); }, val = (s, d) => { const k = on(d); return k < 0 || !s || s.x[k] === null ? null : s.x[k] * 10 ** s.s; };
    if (q.left.length === 0) rule(where + "and in the options figures of the two closes", g.state.rows.length === 8 && [[q.today.day, "now"], [first.day, "then"]].every(([d, k]) => { const gam = val(H0.gex.g, d), upto = x.days.slice(Math.max(0, x.days.indexOf(d) - 251), x.days.indexOf(d) + 1).map((v) => val(H0.gex.g, v)).filter((v) => v !== null); return g.state.rows[5][k] === pct((upto.filter((v) => v < gam).length + upto.filter((v) => v <= gam).length) / 2 / upto.length, 0) && g.state.rows[6][k] === formatScaled(val(H0.volume.np, d), fixedUnitDp(), "$", true) && g.state.rows[7][k] === px(val(H0.volume.pc, d), 2); }));
    rule(where + "each stands on its track where its measure puts it", g.state.rows.every((r) => { const id = ["r1", "r5", "r21", "high", "vol", "gamma", "premium", "putcall"][g.state.rows.indexOf(r)], j = MEASURES.indexOf(id), p = (z) => Math.max(0, Math.min(1, 0.5 + z / 8)); return near(r.a, p(q.today.scaled[j]), 0.03) && near(r.b, p(first.scaled[j]), 0.03); }));
  }
  if (SHOW && (g.side > 0 || g.out.length || g.cut.length || g.faint.length || (o.fits && g.down > 1))) console.log(JSON.stringify({ where, side: g.side, down: g.down, out: g.out, cut: g.cut, faint: g.faint }));
  rule(where + "nothing is cut, runs sideways or leaves its sheet", g.side <= 0 && g.out.length === 0 && g.cut.length === 0 && g.html === 0 && g.busy === false);
  if (o.fits) rule(where + "THE WHOLE OF IT FITS ITS SHEET with no scroll", g.down <= 1);
  rule(where + "every word reads at 4.5 to 1 or better", g.faint.length === 0);
}

const WORLDS = {
  async quiet(go, rule) {
    const w = await go({ api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    let g = await read(w);
    sheetRules(rule, g, X, "", { fits: true });
    const shown = shownOf(X.q), D = load(PURE), k0 = shown.findIndex((s) => s.day === X.q.near[0].day), moved = [...X.on], cross = (s) => { let r = null; for (let k = 1; k <= 10 && !r; k++) if (X.on.has(s.i + k)) r = { said: X.on.get(s.i + k) }; return D.spoken({ ...s, report: r }, F); };
    void moved;
    await w.page.locator(".dy-near").first().click();
    await w.run(200, 100);
    g = await read(w);
    rule("PRESSING A NEAR SESSION LIGHTS ITS PATH, dims the others and reads it out", g.near[0].on === "true" && g.pic.lit >= 4 && g.pic.dots.every((d) => d.dim === (d.k !== k0)) && g.say === cross(shown[k0]) && g.state.days[2] === dayOf(shown[k0].day));
    await w.page.locator(".dy-pic svg").focus();
    await w.page.keyboard.press("End");
    await w.run(200, 100);
    g = await read(w);
    rule("the arrow keys walk the near sessions in the order of the year", g.say === cross(shown[shown.length - 1]) && g.state.days[2] === dayOf(shown[shown.length - 1].day) && g.near.every((n) => n.on === (n.day === dayOf(shown[shown.length - 1].day) ? "true" : "false")));
    await w.page.keyboard.press("ArrowLeft");
    await w.run(200, 100);
    rule("one at a time", (await read(w)).say === cross(shown[shown.length - 2]));
    await w.page.keyboard.press("Escape");
    await w.run(200, 100);
    g = await read(w);
    rule("ESCAPE LETS GO OF THE PATH AND KEEPS THE SHEET", g !== null && g.pic.lit === 0 && g.pic.dots.every((d) => !d.dim) && /^Options price/.test(g.say) && (await w.page.evaluate(() => Boolean(document.querySelector(".ft-sheet #m-days")))));
    const dot = g.pic.dots.find((d) => d.k === 1 && d.x > g.pic.axis[1]), box = await w.page.locator(".dy-pic svg").boundingBox();
    await w.page.mouse.move(box.x + dot.x * box.width / g.pic.W, box.y + dot.y * box.height / g.pic.H);
    await w.run(200, 100);
    g = await read(w);
    rule("a pointer on a dot reads its session, and leaving gives the line back", g.say === cross(shown[1]) && g.pic.lit >= 4);
    await w.page.mouse.move(4, 4);
    await w.run(200, 100);
    rule("the first line returns", /^Options price/.test((await read(w)).say));
    const line = await w.page.locator(".dy-wpic svg").boundingBox();
    await w.page.mouse.move(line.x + line.width / 2, line.y + 20);
    await w.run(200, 100);
    g = await read(w);
    const list = X.windows(X.priced[0].sessions), mid = list.reduce((b, v) => (Math.abs(v.i - (list[0].i + list[list.length - 1].i) / 2) < Math.abs(b.i - (list[0].i + list[list.length - 1].i) / 2) ? v : b));
    rule("A WINDOW UNDER THE POINTER is read out with its days and its move", list.some((v) => Math.abs(v.i - mid.i) <= 1 && g.say.startsWith(dayOf(v.from) + " to " + dayOf(v.to) + ": " + pct(v.move, 1, true) + ", " + (Math.abs(v.move) <= X.priced[0].sd ? "inside" : "beyond"))));
    await w.page.mouse.move(4, 4);
    await w.page.locator('.ls-tools .ui-seg button').nth(1).click();
    await w.run(500, 100);
    g = await read(w);
    rule("ANOTHER EXPIRY PRICES AND COUNTS ITS OWN HORIZON", g.on === dayOf(X.priced[1].expiry) && X.priced[1].sessions !== X.priced[0].sessions);
    sheetRules(rule, g, X, "after another expiry: ", { fits: true, kept: true });
    await w.page.keyboard.press("Escape");
    await w.run(400, 100);
    await press(w);
    await painted(w);
    await w.run(900, 150);
    rule("the expiry a reader chose is kept when the sheet is opened again", (await read(w)).on === dayOf(X.priced[1].expiry));
    const said = await w.page.evaluate(() => { const i = window.FlowsUI.daysLike.info(); return [i.lead, ...i.sections.flatMap((s) => s.lines)]; });
    rule("no line behind the button runs past fourteen words", said.length > 10 && said.every(words));
    rule("nothing but the page's own reads is asked for", w.asked.filter((x) => x === "hist").length === 1 && w.asked.filter((x) => x === "relations").length === 1);
    return w;
  },
  async named(go, rule) {
    const x = nameOf("SYN007"), night = nightOf({ named: 1, mine: [x.q.finding.horizon, x.q.finding.up ? 1 : 0, 0.0002] }), w = await go({ ticker: "SYN007", api: api({ night }) });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, x, "a named difference: ", { night });
    rule("A NAMED DIFFERENCE TAKES ITS COLOUR at its own horizon and nowhere else", g.named && g.table.filter((t) => t.tone).length === 1);
    return w;
  },
  async alone(go, rule) {
    const x = nameOf("SYN007"), night = nightOf({ named: 0 }), w = await go({ ticker: "SYN007", api: api({ night }) });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, x, "a difference by itself: ", { night });
    rule("A DIFFERENCE THAT DOES NOT SURVIVE THE NIGHT TAKES NO COLOUR", x.q.finding !== null && !g.named && g.table.every((t) => t.tone === null) && /^A difference by itself, not once 76 names are read together\./.test(g.find));
    return w;
  },
  async other(go, rule) {
    const night = nightOf({ day: "2026-08-21" }), w = await go({ api: api({ night }) });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    sheetRules(rule, await read(w), X, "beside another night's count: ", { night, fits: true });
    return w;
  },
  async none(go, rule) {
    const x = nameOf("AMZN"), w = await go({ ticker: "AMZN", api: api() });
    rule("the dry run holds a name with too little that is near", x.q.status === "none");
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    sheetRules(rule, await read(w), x, "nothing close enough: ", { fits: true });
    return w;
  },
  async fund(go, rule) {
    const x = nameOf("GDX"), w = await go({ ticker: "GDX", api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, x, "a fund: ", { fits: true });
    rule("A FUND WITH NO OPTIONS HISTORY is compared by its prices, and says so", x.q.left.length === 3 && g.state.rows.length === 5 && g.state.note === "No options history is on record, so prices alone are compared." && !g.state.again);
    return w;
  },
  async bare(go, rule) {
    const x = nameOf("SYN044"), w = await go({ ticker: "SYN044", api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, x, "with nothing priced: ", { told: true });
    rule("with nothing priced the first line is the comparison's", x.priced.length === 0 && g.say === plain(load(PURE).verdict(x.q, F)).head);
    return w;
  },
  async thin(go, rule) {
    const card = plain(emitted("card-" + T));
    card.panels.context.candles = card.panels.context.candles.slice(-150);
    for (const e of card.engine.expiries) if (e.sessions >= 3 && e.smile && e.smile.params) steepen(e);
    const x = nameOf(T, { card }), w = await go({ api: api({ card }) });
    rule("the steep curve gives its own move a chance no textbook gives", x.priced.length > 0 && x.priced.every((e) => e.hold < 0.64));
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, x, "a short record: ", { fits: true });
    rule("A RECORD TOO SHORT TO COMPARE still counts its windows, and says what it lacks", x.q.status === "thin" && g.pic === null && g.none.includes("Too few sessions to compare. " + x.q.eligible + " of the 100 needed have ten sessions after them."));
    return w;
  },
  async failed(go, rule) {
    let down = true;
    const w = await go({ api: api({ hist: () => (down ? { body: { error: { code: "x" } }, status: 500 } : null) }) }), x = nameOf(T, { hist: null });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    let g = await read(w);
    sheetRules(rule, g, x, "its history failed: ", { fits: true });
    rule("A HISTORY THAT COULD NOT BE READ is not called missing, and can be asked for again", /^Its options history could not be read, so prices alone are compared\. ?Retry$/.test(g.state.note) && g.state.again);
    down = false;
    await w.page.locator(".dy-state .ui-more").click();
    await w.until(() => document.querySelectorAll(".dy-state tbody tr").length === 8);
    await w.run(900, 150);
    g = await read(w);
    sheetRules(rule, g, X, "after a retry: ", { fits: true });
    return w;
  },
  async behind(go, rule) {
    const old = { ...emitted("hist-" + T), sessionDate: "2026-08-21" }, w = await go({ api: api({ hist: { ...old, dd: old.dd.slice(0, -1), gex: { ...old.gex, g: { ...old.gex.g, x: old.gex.g.x.slice(0, -1) } }, volume: { ...old.volume, np: { ...old.volume.np, x: old.volume.np.x.slice(0, -1) }, pc: { ...old.volume.pc, x: old.volume.pc.x.slice(0, -1) } } } }) });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    rule("A HISTORY THAT ENDS A SESSION EARLIER says when, and is not read as today's", g.state.rows.length === 5 && g.state.note === "Its options history ends Aug 21, so prices alone are compared." && !g.state.again);
    return w;
  },
  async late(go, rule) {
    let bring = () => {};
    const gate = new Promise((done) => { bring = done; }), w = await go({ api: api({ hist: async () => { await gate; return null; } }) });
    await w.until(() => Boolean(document.querySelector('.ft-dock-b[data-mod="m-days"]')));
    await press(w);
    await w.until(() => /Reading this name/.test((document.querySelector("#m-days .ls-say") || {}).textContent || ""));
    const first = await read(w);
    rule("WHILE ITS YEAR IS STILL ON THE WAY it says so and draws nothing", first !== null && first.say === "Reading this name\u2019s year of sessions." && first.pic === null && first.figs.length === 0);
    bring();
    await w.until(() => Boolean(document.querySelector("#m-days .dy-pic svg")));
    await w.run(900, 150);
    sheetRules(rule, await read(w), X, "once it has arrived: ", { fits: true });
    return w;
  },
  async files(go, rule) {
    let bring = () => {};
    const gate = new Promise((done) => { bring = done; }), w = await go({ api: api(), hold: { [BUNDLE]: gate } });
    await w.until(() => Boolean(document.querySelector('.ft-dock-b[data-mod="m-days"]')));
    await press(w);
    await w.run(1200, 100);
    const first = await w.page.evaluate(() => { const m = document.getElementById("m-days"), p = m && m.querySelector(".ls-load .ls-wait"), r = p && p.getBoundingClientRect(); return { title: m && m.querySelector("h2") ? m.querySelector("h2").textContent : null, says: p ? p.textContent : null, seen: Boolean(r && r.height > 0 && getComputedStyle(m.querySelector(".ls-b")).opacity !== "0") }; });
    rule("WHILE ITS FILES ARE ON THE WAY the sheet is titled and says it is loading, never blank", first.title === "Days like this" && first.says === "Loading this view." && first.seen);
    bring();
    rule("and it is drawn when they arrive", await w.until(() => Boolean(document.querySelector("#m-days .dy-pic svg"))));
    return w;
  },
  async lost(go, rule) {
    const gone = [SCRIPT], w = await go({ api: api(), gone });
    await w.until(() => Boolean(document.querySelector('.ft-dock-b[data-mod="m-days"]')));
    await press(w);
    await w.until(() => [...document.querySelectorAll("#m-days button")].some((b) => /Retry/.test(b.textContent)));
    const first = await w.page.evaluate(() => [...document.querySelectorAll("#m-days button")].map((b) => b.textContent.trim()).join());
    rule("A FILE THAT IS LOST leaves a way to ask again", /Retry/.test(first));
    gone.length = 0;
    await w.page.evaluate(() => [...document.querySelectorAll("#m-days button")].find((b) => /Retry/.test(b.textContent)).click());
    rule("which draws the sheet once the file is there", await w.until(() => Boolean(document.querySelector("#m-days .dy-pic svg"))));
    return w;
  },
  async unstyled(go, rule) {
    const w = await go({ api: api(), gone: [SHEET] });
    await open(w);
    const g = await w.page.evaluate(() => { const m = document.getElementById("m-days"); return { none: [...m.querySelectorAll(".ls-none")].map((n) => n.textContent).join(), svg: m.querySelectorAll(".dy-pic, .dy-near").length }; });
    rule("WITH ITS STYLES LOST nothing is drawn without them, and it says so", g.none === "The styles of this view could not be read." && g.svg === 0);
    return w;
  },
  async due(go, rule) {
    const cardX = plain(emitted("card-x-" + T));
    cardX.earnings.next = { ...cardX.earnings.next, sessions: 3 };
    const x = nameOf(T, { cardX }), w = await go({ api: api({ cardX }) });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, x, "a report due: ", { fits: true });
    rule("A REPORT DUE BEFORE THE EXPIRY IS SAID beside the count of those the year held", g.soon && g.figs[2][2] === "one before " + dayOf(x.priced[0].expiry));
    return w;
  },
  async silent(go, rule) {
    const x = nameOf(T, { cardX: { status: "absent" } }), w = await go({ api: api({ cardX: { status: "absent" } }) });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, x, "with no reports on record: ", { fits: true });
    rule("with no report on record there is a dash and no ring", g.figs[2][1] === DASH && g.pic.dots.every((d) => !d.report) && g.near.every((n) => n.report === null));
    return w;
  },
  async plainless(go, rule) {
    const card = plain(emitted("card-" + T));
    delete card.panels.context.candles;
    const w = await go({ api: api({ card }) });
    await w.until(() => Boolean(document.querySelector(".ft-dock-b")));
    await w.run(1500, 150);
    rule("a card with no daily prices has no such sheet, and the dock says why", await w.page.evaluate(() => { const b = document.querySelector('.ft-dock-b[data-mod="m-days"]'); return !document.getElementById("m-days") && Boolean(b) && b.getAttribute("aria-disabled") === "true" && b.title === "Not on this card: no daily candles to compare."; }));
    return w;
  },
  async phone(go, rule) {
    const w = await go({ size: "phone", api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    const g = await read(w);
    sheetRules(rule, g, X, "on a phone: ");
    rule("ON A PHONE every named session is a thumb tall", g.near.every((n) => n.h >= 44));
    const told = () => w.page.evaluate(() => { const note = (s) => document.querySelector("#m-days " + s + " .ls-ph > span"), box = (n) => n.getBoundingClientRect(), a = note(".dy-fill"), b = note(".dy-win"), pic = box(document.querySelector(".dy-pic svg")), line = box(document.querySelector(".dy-wpic svg")); return { near: a.textContent.trim(), far: pic.top - box(a).bottom, pic: pic.top, year: b.textContent.trim(), yearFar: line.top - box(b).bottom, line: line.top, say: box(document.querySelector("#m-days .ls-say")).bottom, ring: [...document.querySelectorAll("#m-days .lx-plot svg:focus")].map((n) => getComputedStyle(n).outlineStyle).join() }; });
    const D = load(PURE), shown = shownOf(X.q), tap = async (x, y) => { await w.page.touchscreen.tap(x, y); await w.run(300, 100); };
    await w.page.evaluate(() => document.querySelector(".dy-pic").scrollIntoView({ block: "end" }));
    await w.run(300, 100);
    const was = await told(), dot = g.pic.dots.find((d) => d.k === 1 && d.x > g.pic.axis[1]), at = await w.page.locator(".dy-pic svg").boundingBox();
    await tap(at.x + dot.x * at.width / g.pic.W, at.y + dot.y * at.height / g.pic.H);
    const now = await told();
    rule("A SESSION TAPPED ON A PHONE IS READ RIGHT ABOVE THE PICTURE, which does not move, since the first line has scrolled away", was.say < at.y - 200 && now.near.startsWith(dayOf(shown[1].day) + ": " + shown[1].change.map((v) => pct(v, 1, true)).join(", ")) && now.near !== was.near && now.far >= 0 && now.far < 40 && Math.abs(now.pic - was.pic) < 1);
    rule("A PRESSED PICTURE WEARS NO FRAME OF THE BROWSER'S OWN", now.ring === "none");
    await tap(at.x + at.width - 3, at.y + at.height - 3);
    rule("a tap beside the dots gives the words back", (await told()).near === was.near);
    await w.page.setViewportSize({ width: 430, height: 932 });
    await w.run(600, 100);
    await w.page.evaluate(() => document.querySelector(".dy-pic").scrollIntoView({ block: "end" }));
    await w.run(300, 100);
    const wider = await read(w), one = wider.pic.dots.find((d) => d.k === 1 && d.x > wider.pic.axis[1]), then = await told(), on = await w.page.locator(".dy-pic svg").boundingBox();
    await tap(on.x + one.x * on.width / wider.pic.W, on.y + one.y * on.height / wider.pic.H);
    const held = await told();
    rule("AND ON A WIDER PHONE, where the short line would fit beside the title, the picture stands as still", held.near !== then.near && Math.abs(held.pic - then.pic) < 1 && held.far >= 0 && held.far < 40);
    await tap(on.x + on.width - 3, on.y + on.height - 3);
    await w.page.setViewportSize({ width: 390, height: 844 });
    await w.run(600, 100);
    await w.page.evaluate(() => { document.querySelector(".ft-sheet-b").scrollTop = 0; });
    await w.run(300, 100);
    const e = X.priced.find((p) => dayOf(p.expiry) === g.on), line = await w.page.locator(".dy-wpic svg").boundingBox();
    await tap(line.x + line.width / 2, line.y + line.height / 2);
    const year = await told(), list = X.windows(e.sessions);
    rule("the sheet stands still under the finger, its first line in view and unchanged", year.say > 0 && year.say < line.y && Math.abs(year.line - line.y) < 1 && /^Options price/.test((await read(w)).say));
    rule("A WINDOW TAPPED STAYS READ after the finger lifts, beside its picture", list.some((v) => year.year.startsWith(dayOf(v.from) + " to " + dayOf(v.to) + ": " + pct(v.move, 1, true))) && year.yearFar >= 0 && year.yearFar < 40 && Math.abs(year.line - line.y) < 1);
    return w;
  },
  async sideways(go, rule) {
    const w = await go({ size: [844, 390], api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    for (const [size, where] of [[[844, 390], "a phone held sideways"], [[900, 700], "a window of 900 px"]]) {
      await w.page.setViewportSize({ width: size[0], height: size[1] });
      await w.run(700, 150);
      const g = await read(w), wide = await w.page.evaluate(() => { const s = document.querySelector("#m-days"), r = s.getBoundingClientRect(); return [...s.querySelectorAll(".dy-out, .dy-state table, .ls-figs, .dy-pic, .dy-wpic, .dy-three")].filter((n) => { const b = n.getBoundingClientRect(); return b.width && b.right > r.right + 0.6; }).map((n) => String(n.className)); }), broken = await w.page.evaluate(() => [...document.querySelectorAll("#m-days .ls-ph h3")].filter((n) => n.getBoundingClientRect().height > 26).map((n) => n.textContent));
      if (SHOW) console.log("  " + where + ": " + JSON.stringify([g.side, g.out, g.cut, wide, broken]));
      rule("NO COLUMN OF A TABLE IS CUT AND NO HEADING BROKEN on " + where, g.side <= 0 && g.out.length === 0 && wide.length === 0 && broken.length === 0);
    }
    return w;
  },
  async narrow(go, rule) {
    const x = nameOf("AMZN"), w = await go({ ticker: "AMZN", size: [360, 740], api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    await w.page.evaluate(() => document.querySelector(".dy-pic").scrollIntoView({ block: "end" }));
    await w.run(300, 100);
    const g = await read(w), at = () => w.page.evaluate(() => { const n = document.querySelector("#m-days .dy-fill .ls-ph > span"); return { top: document.querySelector(".dy-pic svg").getBoundingClientRect().top, note: n.textContent.trim(), tall: n.getBoundingClientRect().height }; }), was = await at(), box = await w.page.locator(".dy-pic svg").boundingBox(), dot = g.pic.dots[0];
    await w.page.mouse.click(box.x + dot.x * box.width / g.pic.W, box.y + dot.y * box.height / g.pic.H);
    await w.run(300, 100);
    const now = await at();
    if (SHOW) console.log("  narrow: " + JSON.stringify([was, now]));
    rule("A READING SHORTER THAN THE WORDS IT TAKES THE PLACE OF moves nothing", x.q.status === "none" && was.tall > 24 && /^[A-Z][a-z]{2} \d+: [+\u2212]/.test(now.note) && Math.abs(now.top - was.top) < 1);
    return w;
  },
  async tablet(go, rule) {
    const w = await go({ size: "tablet", api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    sheetRules(rule, await read(w), X, "at 1024: ", { fits: true, short: true, bareLine: true });
    const e = X.priced.reduce((b, p) => (Math.abs(p.sessions - 5) < Math.abs(b.sessions - 5) ? p : b)), all = X.windows(e.sessions), held = pct(all.filter((v) => Math.abs(v.move) <= e.sd).length / all.length, 0), said = [];
    for (const width of [860, 800, 740, 680, 620, 560]) {
      await w.page.evaluate((px) => { document.querySelector("#m-days .ls-h").style.width = px + "px"; }, width);
      await w.run(300, 100);
      said.push(await w.page.evaluate(() => { const n = document.querySelector("#m-days .ls-say"); return { t: n.textContent, over: n.scrollWidth - n.clientWidth }; }));
    }
    if (SHOW) console.log("  narrower: " + JSON.stringify(said.map((v) => [v.over, v.t])));
    const long = /^Options price \u00b1([\d.]+%) from \w+ \d+ to (\w+ \d+)\. The year stayed inside (\d+%) of the time\.$/, short = /^Priced \u00b1([\d.]+%), \w+ \d+ to (\w+ \d+); the year held (\d+%)\.$/;
    rule("WITH LESS ROOM THE FIRST LINE SAYS BOTH HALVES IN FEWER WORDS, and is never cut", said.some((v) => short.test(v.t) && v.over <= 0) && said.every((v) => { const f = v.t.match(long) || v.t.match(short); return (v.over <= 0 || short.test(v.t)) && f !== null && tells(f[1], e.sd, 1) && f[2] === dayOf(e.expiry) && f[3] === held; }));
    return w;
  },
  async wide(go, rule) {
    const w = await go({ size: "wide", api: api(), init: () => { window.__drawn = []; new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) { const c = m.target.closest && m.target.closest(".ftg-card"); if (String(n.nodeName).toLowerCase() === "svg" && c && /Days like this/.test(c.textContent)) window.__drawn.push([Number(n.getAttribute("height")), m.target.clientHeight, c.querySelectorAll(".lx-cells > *").length]); } }).observe(document, { childList: true, subtree: true }); } });
    await w.until(() => { const c = [...document.querySelectorAll(".ftg-card")].find((n) => /Days like this/.test(n.textContent)); return Boolean(c && c.querySelector("svg .dy-band")); });
    await w.run(600, 150);
    const c = await w.page.evaluate(() => { const n = [...document.querySelectorAll(".ftg-card")].find((k) => /Days like this/.test(k.textContent)); if (!n) return null; const flat = (q) => { const e = n.querySelector(q); return e ? e.textContent.replace(/\s+/g, " ").trim() : null; }; return { sub: flat(".ftg-sub"), fig: flat(".ftg-f"), unit: flat(".ftg-u"), foot: flat(".ftg-foot"), cells: [...n.querySelectorAll(".lx-cells > *")].map((e) => [...e.children].map((k) => k.textContent.trim())), line: [...n.querySelectorAll(".dy-in")].flatMap((p) => [...p.getAttribute("d").matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)]).length }; });
    const e = X.priced.reduce((b, p) => (Math.abs(p.sessions - 5) < Math.abs(b.sessions - 5) ? p : b)), list = X.windows(e.sessions), into = list.filter((v) => Math.abs(v.move) <= e.sd), held = list.filter((v) => v.report);
    rule("ON A LARGE SCREEN THE YEAR HAS ITS OWN CARD among the others, with the sheet's own figures", c !== null && c.sub === "the year against " + dayOf(e.expiry) && c.fig === pct(into.length / list.length, 0) && c.unit === "of " + e.sessions + "-session windows inside" && c.line === list.length && c.cells.length === 3 && tells(c.cells[0][1].slice(1), e.sd, 1) && sameOdds(c.cells[1], list, e.hold) && c.cells[2][1] === held.filter((v) => Math.abs(v.move) <= e.sd).length + " of " + held.length);
    const drawn = await w.page.evaluate(() => window.__drawn);
    rule("THE CARD'S PICTURE IS DRAWN AFTER ITS FIGURES, at the height they leave it, so nothing is printed over them", drawn.length > 0 && drawn.every(([tall, box, cells]) => Math.abs(tall - box) <= 1 && cells === 3));
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    sheetRules(rule, await read(w), X, "at 2560: ", { fits: true });
    return w;
  },
  async page(go, rule) {
    const w = await go({ hash: "#m-days", api: api() });
    rule("the page goes to the sheet", await w.until(() => window.scrollY > 200, null, 220));
    await w.page.evaluate(() => { const above = document.getElementById("m-movelab"); above.style.minHeight = above.getBoundingClientRect().height + 400 + "px"; });
    rule("the sheet is drawn in the one-page view", await painted(w, 220));
    await w.run(2500, 150);
    const at = await w.page.evaluate(() => { const m = document.getElementById("m-days").getBoundingClientRect(), bar = [...document.querySelectorAll("#fxIndex, .fx-bar, .flows-bar, header")].filter((n) => /sticky|fixed/.test(getComputedStyle(n).position)).reduce((a, n) => Math.max(a, n.getBoundingClientRect().bottom), 0); return { top: m.top, bar, tall: innerHeight }; });
    rule("A LINK TO THE SHEET LANDS ON IT, once the sheets above have grown", at.top >= at.bar - 2 && at.top < at.bar + 60);
    sheetRules(rule, await read(w), X, "in the one-page view: ");
    return w;
  },
  async forced(go, rule) {
    const w = await go({ api: api() });
    if (!(await open(w))) { rule("the sheet is drawn", false); return w; }
    await w.page.emulateMedia({ forcedColors: "active" });
    await w.run(300, 100);
    const c = await w.page.evaluate(() => { const i = document.createElement("i"); i.style.color = "CanvasText"; document.body.append(i); const ink = getComputedStyle(i).color; i.remove(); const back = (s) => [...document.querySelectorAll(s)].map((n) => getComputedStyle(n).backgroundColor); return { ink, at: back("#m-days .dy-at"), chance: back("#m-days .dy-chance") }; });
    rule("in forced colours the marks take the reader's ink and stand apart from the band", c.at.length > 3 && c.at.every((v) => v === c.ink) && c.chance.length === 3 && c.chance.every((v) => v !== c.ink));
    return w;
  },
};

const PLANTS = [
  ["PRICED FROM THE CARD'S TEN-SESSION FIGURE", ["quiet"], { [SCRIPT]: (s) => once(s, "sd: w.sdQ, hold:", "sd: x.card.panels.pricedMove.impliedMove, hold:") }],
  ["A TEXTBOOK'S SHARE PRINTED AS WHAT OPTIONS PRICE", ["thin"], { [SCRIPT]: (s) => once(s, "hold: w.q(w.S * (1 + w.sdQ)) - w.q(w.S * (1 - w.sdQ)) }", "hold: 0.6827 }") }],
  ["the year's move read at even odds, not the priced ones", ["quiet"], { [SCRIPT]: (s) => once(s, "rest = [...note.childNodes], even = sameOdds(all, e.hold);", "rest = [...note.childNodes], even = sameOdds(all, 0.5);") }],
  ["A SESSION TAPPED ON A PHONE ANSWERED OUT OF SIGHT", ["phone"], { [SCRIPT]: (s) => once(s, "const on = long !== null && NARROW.matches;", "const on = false;") }],
  ["the browser's white frame round a pressed picture", ["phone"], { [BASE]: (s) => once(s, '.flows-body[data-lux="1"] svg:focus:not(:focus-visible) { outline: 0; }\n', "") }],
  ["two columns kept in a window of 900 px", ["sideways"], { [SHEET]: (s) => once(s, "@media (max-width: 1023.98px) {", "@media (max-width: 899.98px) {") }],
  ["two columns kept on a phone held sideways", ["sideways"], { [SHEET]: (s) => once(s, "@media (max-width: 1023.98px) {", "@media (max-width: 767.98px) {") }],
  ["a sheet that jumps under the finger as its first line grows shorter", ["phone"], { [SCRIPT]: (s) => once(s, "f.say(NARROW.matches ? null : long);", "f.say(long);") }],
  ["a picture that jumps as two lines give way to one", ["narrow"], { [SCRIPT]: (s) => once(s, 'if (on && !n.classList.contains("is-read")) n.style.minHeight = n.getBoundingClientRect().height + "px";', "") }],
  ["a note that climbs beside the title as it grows shorter", ["phone"], { [SHEET]: (s) => once(s, '  .flows-body[data-lux="1"] .dy-fill .ls-ph > span { flex: 1 1 100%; }\n', "") }],
  ["a tapped window forgotten as the finger lifts", ["phone"], { [SCRIPT]: (s) => once(once(s, 'svg.addEventListener("click", near);', 'svg.addEventListener("pointerdown", near);'), 'svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") go(null); });', 'svg.addEventListener("pointerleave", () => go(null));') }],
  ["the first line without the close it was priced at", ["quiet"], { [SCRIPT]: (s) => once(s, 'F.pct(e.sd, 1) + " from " + F.day(from) + " to "', 'F.pct(e.sd, 1) + " to "') }],
  ["the year's lit lines drawn as quiet ones", ["quiet"], { [SCRIPT]: (s) => once(s, "d: rows(c.each.filter((e) => e.out), c.x)", "d: rows(c.each.filter((e) => !e.out), c.x)") }],
  ["windows of ten sessions beside a five-session price", ["quiet"], { [SCRIPT]: (s) => once(s, "R.Q.windowsInside({ ...R.input, reports: R.reports }, { sessions: e.sessions, move: e.sd })", "R.Q.windowsInside({ ...R.input, reports: R.reports }, { sessions: 10, move: e.sd })") }],
  ["overlapping windows told as separate", ["quiet"], { [SCRIPT]: (s) => once(s, 'h("i", null, F.int(w.separate) + " separate at most")', 'h("i", null, F.int(w.windows) + " separate at most")') }],
  ["an expiry whose picture stays at the last one", ["quiet"], { [SCRIPT]: (s) => once(s, "drawYear(el, W, H, all, e.sd, { label:", "drawYear(el, W, H, windowsAt(R, list[0]), list[0].sd, { label:") }],
  ["the nearest named are the first of the counted", ["quiet"], { [SCRIPT]: (s) => once(s, "const near = (q.near || []).slice(0, NEAR), shown", "const near = q.cases.slice(0, NEAR).map((c) => ({ ...c, counted: true })), shown") }],
  ["a path that lights the wrong session", ["quiet"], { [SCRIPT]: (s) => once(s, "const k = shown.findIndex((d) => d.day === c.day), b = h(", "const k = near.indexOf(c), b = h(") }],
  ["Escape closes the sheet with a path lit", ["quiet"], { [SCRIPT]: (s) => once(s, 'if (e.key === "Escape" && api.sel !== null) { e.preventDefault(); e.stopPropagation(); api.pick(null); return; }', "").replace('svg.dataset.esc = "first";\n      const pts', "const pts") }],
  ["the chosen expiry forgotten", ["quiet"], { [SCRIPT]: (s) => once(s, "KEPT.set(key, list[k].expiry);", "") }],
  ["A DIFFERENCE COLOURED THOUGH IT DID NOT SURVIVE", ["alone"], { [SCRIPT]: (s) => once(s, "on = Boolean(g && g.named && g.horizon === n)", "on = Boolean(q.finding && q.finding.horizon === n)") }],
  ["another night's count told as tonight's", ["other"], { [SCRIPT]: (s) => once(s, "night.day === q.today.day && ", "") }],
  ["a middle drawn for sessions that were not close", ["none"], { [SCRIPT]: (s) => once(s, "middle: q.middle ? move(q.middle[n]) : null", "middle: q.middle ? move(q.middle[n]) : move(q.near[0].ahead[j])") }],
  ["a failed history told as none, with no way back", ["failed"], { [SCRIPT]: (s) => once(s, "if (hist && hist.failed) return", "if (hist && hist.never) return") }],
  ["yesterday's history read as today's", ["behind"], { [SCRIPT]: (s) => once(s, 'if (hist && hist.off) return { text: "Its options history ends "', 'if (hist && hist.never) return { text: "Its options history ends "') }],
  ["a comparison drawn before its history has come", ["late"], { [SCRIPT]: (s) => once(s, "if (x.hist && x.hist.loading) {", "if (false) {") }],
  ["A BLANK SHEET WHILE ITS FILES LOAD", ["files"], { [FRAME]: (s) => once(s, "}), 240);", "}), 24e5);") }],
  ["drawn without its styles", ["unstyled"], { [SCRIPT]: (s) => once(s, "onerror: () => done(false)", "onerror: () => done(true)") }],
  ["a report due before the expiry left unsaid", ["due"], { [SCRIPT]: (s) => once(s, "const soon = R.next !== null && R.next <= e.sessions,", "const soon = false,") }],
  ["a gap where the year's line belongs", ["page"], { [SHEET]: (s) => once(s, "#ftGrid .dy-win { min-height: 156px; }", "#ftGrid .dy-win { max-height: 48px; }") }],
  ["a link that lands above the sheet", ["page"], { "/assets/js/flows-ticker.js": (s) => once(s, "    grown.observe(gridEl);\n", "") }],
  ["the first line cut where there is less room", ["tablet"], { [SCRIPT]: (s) => once(s, ' + " of the time.", "Priced \\u00b1" + F.pct(e.sd, 1) + ", " + F.day(from) + " to " + F.day(e.expiry) + "; the year held " + F.pct(w.share, 0) + "."]', ' + " of the time."]') }],
  ["a phone's sessions too short to press", ["phone"], { [SHEET]: (s) => once(s, "  .dy-near { grid-template-columns: minmax(0, 1fr) auto; min-height: 44px; }\n", "  .dy-near { grid-template-columns: minmax(0, 1fr) auto; min-height: 0; padding-block: 0; }\n") }],
  ["the large card counts another horizon", ["wide"], { [SCRIPT]: (s) => once(s, "i = R ? opening(R.priced) : -1", "i = R ? R.priced.length - 1 : -1") }],
  ["the card's picture drawn before its figures, and over them", ["wide"], { [NAME]: (s) => once(once(s, "      v.draw(el);\n", ""), '      put1(".ftg-foot", v.foot);\n', '      v.draw(el);\n      put1(".ftg-foot", v.foot);\n') }],
  ["marks lost in forced colours", ["forced"], { [SHEET]: (s) => once(s, "  .dy-track .dy-chance, .dy-k.is-year i { background: GrayText; }\n", "  .dy-track .dy-chance { background: CanvasText; }\n") }],
];
for (const [name, , patch] of PLANTS) for (const [f, build] of Object.entries(patch)) ok(build(file(f)) !== file(f), `PLANTED, ${name}: the build applies`);
void CLOSED;

const need = Object.keys(WORLDS).filter((n) => !ONLY || ONLY.test(n));
const browser = need.length || (ONLY && ONLY.test("plants")) ? await launch() : null;
async function run(names, patch = {}) {
  const bad = [];
  for (const name of names) {
    let ruled = 0;
    const go = (o) => openName(browser, { ...o, patch });
    const rule = (what, pass) => { ruled++; if (pass !== true) bad.push(name + ": " + what); };
    try { const w = await WORLDS[name](go, rule); if (w.errors.length && !/Failed to load/.test(w.errors[0])) bad.push(name + ": a page error, " + w.errors[0].slice(0, 160)); await w.close(); } catch (e) { bad.push(name + ": could not finish, " + String(e && e.message ? e.message : e).split("\n")[0].slice(0, 180)); }
    if (!Object.keys(patch).length) checks += ruled;
  }
  return bad;
}
for (const name of need) {
  const t0 = Date.now(), bad = await run([name]);
  if (SHOW) console.log(`  ${name} ${Date.now() - t0} ms ${bad.join(" | ")}`); else assert.deepEqual(bad, [], "DAYS LIKE THIS: " + bad.join(" | "));
}
for (const [name, worlds, patch] of PLANTS) {
  if (ONLY && !ONLY.test("plants")) continue;
  const bad = await run(worlds, patch), real = bad.filter((b) => !/could not finish/.test(b));
  if (SHOW) console.log(`  planted ${name}: ${bad[0] || "NOT CAUGHT"}`); else assert.ok(real.length > 0, `PLANTED, ${name}: ${bad[0] || "no rule caught it"}`);
  planted++;
}
if (browser) await browser.close();
console.log(`\u2713 flows-days-render: ${checks} assertions, ${planted} planted wrong builds caught; what options price against what the year did, the nearest sessions beside every other, the test and the two days, each figure by another count, in every state the sheet can be in, on a phone, at 1024 and at 2560 px.`);
