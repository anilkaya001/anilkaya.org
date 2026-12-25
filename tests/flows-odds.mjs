import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import { applyTransforms, loadMutated } from "./truth/mutants.mjs";
import { compare, assertBudget } from "./lib/cpu-budget.mjs";
import { smileGate } from "../shared/flows-gate.js";
import { riskNeutralCdf } from "../shared/flows-quant-density.js";
import { sliceTotalVariance } from "../shared/flows-quant-smile.js";
import { sliceFromSummary } from "../shared/flows-quant-card.js";
import { normCdf } from "../shared/flows-quant-bs.js";
import { mulberry32 } from "../shared/flows-stats.js";
import { bootUI } from "./lib/ui-boot.mjs";
import { buildQuantBundle, ODDS_BUNDLE_ENTRY, ODDS_BUNDLE_OUT, ODDS_GLOBAL } from "../scripts/build-flows-quant-bundle.mjs";

const LEAF = "shared/flows-quant-odds.js", PAGE = "assets/js/flows-ticker-odds.js", CHART = "assets/js/flows-bars.js";
const FIX = JSON.parse(readFileSync(new URL("./fixtures-odds.json", import.meta.url), "utf8"));
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const near = (a, b, tol) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const copy = (v) => JSON.parse(JSON.stringify(v));
const SOUND = { smileGate };
const world = (name) => copy(FIX.worlds.find((w) => w.name === name).card);
const sviAt = (p, k) => p.a + p.b * (p.rho * (k - p.m) + Math.sqrt((k - p.m) ** 2 + p.sigma ** 2));
const curve = (expiry, sessions, F, params, more = {}) => ({ expiry, sessions, forward: { F }, smile: { method: "essvi", params, n: 21, dk: 0.02, rmseIvPts: 0.4, kq: [-0.3, 0.25], ...more } });
const LEVEL = { a: 0.002, b: 0.05, rho: -0.3, m: 0.01, sigma: 0.08 };
const scaled = (p, by) => ({ ...p, a: p.a * by, b: p.b * by });
const STEEP = { a: 0.0002, b: 0.012, rho: -0.5, m: 0.012, sigma: 0.02 };

const walks = new Map();
function walked(m, s, K, { paths = 16000, per = 6, read = (j, k) => sviAt(m.knots[j].p, k), id = m.knots.map((q) => q.p) } = {}) {
  const key = JSON.stringify([m.spot, s, K, id, m.report && m.report.share]);
  if (walks.has(key)) return walks.get(key);
  const rnd = mulberry32(7), pull = () => { const r = Math.sqrt(-2 * Math.log(1 - rnd())), a = 2 * Math.PI * rnd(); return [r * Math.cos(a), r * Math.sin(a)]; };
  const x = new Float64Array(paths).fill(Math.log(m.spot)), held = new Float64Array(paths).fill(1), B = Math.log(K), up = B > x[0], nodes = 181, reach = 0.9, v = new Float64Array(nodes);
  for (let u = 1; u <= s; u++) {
    const j = m.seg[u], L0 = u - 1 === (j ? m.knots[j - 1].s : 0) ? 0 : m.L[u - 1], leap = m.report && m.report.step && m.report.session === u ? m.report.share : 0, W = (L, k) => (j ? (1 - L) * read(j - 1, k) : 0) + L * read(j, k);
    if (leap) for (let i = 0; i < paths; i += 2) { const z = pull()[0]; for (const [q, sign] of [[i, 1], [i + 1, -1]]) { const k = x[q] - m.lnF[u - 1], w = W(L0 + leap, k) - W(L0, k); x[q] += sign * z * Math.sqrt(w) - w / 2; if (up ? x[q] >= B : x[q] <= B) held[q] = 0; } }
    for (let i = 0; i < per; i++) {
      const at = (f) => L0 + leap + f * (m.L[u] - L0 - leap), a = at(i / per), b = at((i + 1) / per), mid = (a + b) / 2, F = m.lnF[u - 1] + ((i + 0.5) / per) * (m.lnF[u] - m.lnF[u - 1]), drift = (m.lnF[u] - m.lnF[u - 1]) / per, e = 5e-4;
      for (let n = 0; n < nodes; n++) { const k = -reach + (2 * reach * n) / (nodes - 1), w = W(mid, k), d = (W(mid, k + e) - W(mid, k - e)) / (2 * e), c = (W(mid, k + e) - 2 * w + W(mid, k - e)) / (e * e); v[n] = (W(b, k) - W(a, k)) / Math.max(0.05, (1 - (k * d) / (2 * w)) ** 2 - ((d * d) / 4) * (1 / w + 0.25) + c / 2); }
      for (let q = 0; q < paths; q += 2) { const z = pull()[0]; for (const [n, sign] of [[q, 1], [q + 1, -1]]) { const p = Math.min(nodes - 1.001, Math.max(0, ((x[n] - F + reach) / (2 * reach)) * (nodes - 1))), f = Math.floor(p), w = v[f] + (p - f) * (v[f + 1] - v[f]), to = x[n] + drift - w / 2 + sign * z * Math.sqrt(w), d0 = x[n] - B, d1 = to - B; held[n] *= d0 * d1 <= 0 ? 0 : 1 - Math.exp((-2 * d0 * d1) / w); x[n] = to; } }
    }
  }
  const out = 1 - held.reduce((t, q) => t + q, 0) / paths;
  walks.set(key, out);
  return out;
}

ok(FIX.provenance.generatorSha256 === createHash("sha256").update(readFileSync(new URL("./gen-odds-fixtures.py", import.meta.url))).digest("hex"), "the fixture was written by the committed generator");
ok(FIX.provenance.digits === 40 && /^\d+\.\d+/.test(FIX.provenance.mpmath), "the fixture names mpmath, its version and 40 digits");

function battery(M, bad = []) {
  const rule = (name, pass) => { checks++; if (!pass) bad.push(name); };
  const block = (sd, silent = {}, eventDay = "2027-01-27") => ({ status: "ok", eventMove: { sd }, silent, earnings: { eventDay } });
  const own = (card) => { const ev = card && card.engine && card.engine.event; return ev ? block(ev.jq, {}, ev.date) : null; };
  const model = (card, term, now = null, more = {}) => M.oddsModel(card, { smileGate, term: term === undefined ? own(card) : term, now, ...more });

  let worst = { above: 0, density: 0, quantile: 0, column: 0, clock: 0 };
  for (const w of FIX.worlds) {
    const m = model(w.card, undefined, w.now);
    rule(`${w.name}: THE MODEL READS EVERY SOUND CURVE STILL AHEAD`, m.ok && m.knots.length === w.card.engine.expiries.filter((e) => e.expiry > w.dates[0]).length && !m.left.length);
    if (!m.ok) continue;
    rule(`${w.name}: ONE SLOT A SESSION, WITH NO WEEKEND OR HOLIDAY AMONG THEM`, JSON.stringify(m.dates) === JSON.stringify(w.dates) && m.last === w.dates.length - 1);
    for (const r of w.rows) {
      worst.clock = Math.max(worst.clock, Math.abs(m.L[r.s] - r.clock), Math.abs(Math.exp(m.lnF[r.s]) / r.forward - 1));
      const col = M.column(m, r.s, Float64Array.from(r.K), new Float64Array(r.K.length));
      r.K.forEach((K, i) => {
        const p = M.above(m, r.s, K);
        worst.above = Math.max(worst.above, Math.abs(p - r.above[i]));
        worst.density = Math.max(worst.density, Math.abs(M.density(m, r.s, K) / r.density[i] - 1));
        worst.column = Math.max(worst.column, Number.isFinite(col[i]) ? Math.abs(col[i] - r.above[i]) : 1);
      });
      FIX.lines.forEach((p, i) => { const q = M.quantile(m, r.s, p); worst.quantile = Math.max(worst.quantile, q === null ? 1 : Math.abs(q / r.quantiles[i] - 1)); });
    }
  }
  rule("THE CHANCE OF FINISHING ABOVE K IS -dC/dK. WITH C = F N(d1) - K N(d2), F n(d1) = K n(d2) AND ds/dK = w'(k) / (2 s K), THAT IS N(d2) - n(d2) w'(k) / (2 s): WITHIN 1e-9 OF THE NUMERICAL DERIVATIVE OF THE BLACK PRICE AT 40 DIGITS", worst.above < 1e-9);
  rule("THE DENSITY g(k) n(d2) / (s K) IS THE SECOND DERIVATIVE OF THE SAME PRICE WITHIN 1e-9", worst.density < 1e-9);
  rule("EVERY QUANTILE IS WITHIN 1e-9 OF THE ROOT FOUND AT 40 DIGITS", worst.quantile < 1e-9);
  rule("A COLUMN HOLDS THE SAME CHANCES AS ONE POINT AT A TIME", worst.column < 1e-9);
  rule("THE CLOCK STEPS ONCE A SESSION, THE FORWARD IS LOG-LINEAR IN CALENDAR DAYS", worst.clock < 1e-12);

  for (const w of FIX.worlds) {
    const m = model(w.card, undefined, w.now);
    if (!m.ok) { rule(`${w.name}: a model`, false); continue; }
    const s = w.rows[Math.floor(w.rows.length / 2)].s, F = Math.exp(m.lnF[s]), sd = Math.log(M.quantile(m, s, 0.95) / M.quantile(m, s, 0.05)) / 3.29;
    let mass = 0, mean = 0;
    const N = 24000, top = Math.asinh(26 / Math.max(sd, 0.05)), h = (2 * top) / N;
    for (let i = 0; i <= N; i++) {
      const x = -top + i * h, k = sd * Math.sinh(x), K = F * Math.exp(k), f = M.density(m, s, K) * K * sd * Math.cosh(x) * (i === 0 || i === N ? 1 : i % 2 ? 4 : 2);
      if (Number.isFinite(f)) { mass += f; mean += f * K; }
    }
    rule(`${w.name}: THE DENSITY INTEGRATES TO ONE`, near((mass * h) / 3, 1, 1e-7));
    rule(`${w.name}: THE MEAN IS THE FORWARD`, near((mean * h) / 3, F, 1e-7));
    let falls = true, widens = true, before = 0;
    for (let t = 1; t <= m.last; t++) {
      const lo = M.quantile(m, t, 0.05), hi = M.quantile(m, t, 0.95), band = Math.log(hi / lo);
      if (!(band > before)) widens = false;
      before = band;
      for (let i = 0, last = 2; i <= 160; i++) { const p = M.above(m, t, lo * 0.7 * Math.pow((hi * 1.4) / (lo * 0.7), i / 160)); if (!(p <= last + 1e-13)) falls = false; last = p; }
      if (Math.abs(M.above(m, t, lo) - 0.95) > 1e-12 || Math.abs(M.above(m, t, hi) - 0.05) > 1e-12) falls = false;
    }
    rule(`${w.name}: THE CHANCE FALLS AS THE PRICE RISES`, falls);
    rule(`${w.name}: THE BAND WIDENS WITH EVERY SESSION`, widens);
    let engine = 0;
    if (!w.now) for (const e of w.card.engine.expiries) for (const u of [0.8, 0.92, 1, 1.07, 1.25]) engine = Math.max(engine, Math.abs(1 - riskNeutralCdf(sliceFromSummary({ ...e, T: e.sessions / 252 }), e.forward.F * u) - M.above(m, e.sessions, e.forward.F * u)));
    rule(`${w.name}: AT AN EXPIRY THE FIELD IS THE ENGINE'S OWN DISTRIBUTION`, engine < 1e-12);
  }

  const atm = (m, t) => { const j = m.seg[t], lo = j ? sviAt(m.knots[j - 1].p, 0) : 0, hi = sviAt(m.knots[j].p, 0); return lo + m.L[t] * (hi - lo); };
  {
    const m = model(world("report")), steps = [], term = block;
    for (let t = 1; t <= m.last; t++) steps.push(atm(m, t) - (t > 1 ? atm(m, t - 1) : 0));
    rule("THE REPORT'S SESSION IS THE EVENT'S OWN DATE ON THE CALENDAR", m.report && m.report.session === 25 && m.dates[25] === "2027-01-27" && m.report.step && m.report.inside);
    rule("THE REPORT'S SESSION GETS THE SQUARE OF THE PUBLISHED MOVE", near(steps[24], 0.069 ** 2, 1e-12));
    rule("THE REST OF THE STRETCH IS SHARED EQUALLY", [22, 23, 25, 26].every((i) => Math.abs(steps[i] - steps[22]) < 1e-15) && steps[24] > 4 * steps[23]);
    rule("THE STRETCH STILL ENDS ON ITS EXPIRY", near(atm(m, 27), sviAt(m.knots[2].p, 0), 1e-14) && near(atm(m, 22), sviAt(m.knots[1].p, 0), 1e-14));
    const c = world("report");
    c.engine.event.date = "2027-01-24";
    rule("A REPORT DATED ON A SUNDAY MOVES THE NEXT SESSION", model(c).report.session === 23);
    c.engine.event.date = "2027-03-10";
    const far = model(c).report;
    rule("A REPORT PAST THE LAST SOUND EXPIRY IS OUTSIDE AND DRAWS NO STEP", far.inside === false && far.step === false);
    c.engine.event = { date: "2027-01-27", confirmed: true, jq: 0.069 };
    for (const [said, lost] of [["LATE", null], ["LOST", undefined], ["PENDING", { status: "pending" }]]) {
      const r = M.oddsModel(c, { smileGate, term: lost }), q = r.report;
      rule(`WITH THE REPORT'S OWN BLOCK ${said} NO STEP IS DRAWN, WHATEVER THE ENGINE HOLDS, AND THE REASON IS SAID`, q.step === false && q.code === "unread" && q.move === null && near(r.L[23], 0.2, 1e-12) && M.reasons(r).report.why === M.ODDS_WHY.unread);
    }
    rule("THE STEP IS THE MOVE THE PAGE PRINTS, NOT THE ENGINE'S OWN, WHEN THE TWO DIFFER", ((r) => r.step && r.move === 0.06 && near(atm(model(c, term(0.06)), 25) - atm(model(c, term(0.06)), 24), 0.06 ** 2, 1e-12) && M.reasons(model(c, term(0.06))).report.move === 0.06)(model(c, term(0.06)).report));
    rule("WHEN THE PRINTED MOVE DOES NOT FIT ITS TWO EXPIRIES THE FITTED ONE IS DRAWN AND SAID", ((r) => r.step && r.move === 0.069)(model(c, term(0.2)).report) && M.reasons(model(c, term(0.2))).report.move === 0.069);
    for (const code of ["far", "noisy", "no-premium"]) {
      const r = model(c, term(null, { eventMove: code })).report;
      rule(`A MOVE THE TERM BLOCK WITHHOLDS AS ${code} IS NOT DRAWN FROM ANOTHER BLOCK`, r.step === false && r.code === code && r.move === null);
    }
    rule("THE TERM BLOCK OF ANOTHER REPORT PRICES NOTHING HERE", model(c, term(0.06, {}, "2026-10-28")).report.step === false && model(c, term(0.06, {}, "2026-10-28")).report.code === "unpublished");
    c.engine.event.jq = 0.2;
    rule("A MOVE LARGER THAN ITS TWO EXPIRIES ALLOW IS NOT DRAWN", model(c, term(0.2)).report.step === false && model(c, term(0.2)).report.code === "exceeds");
    rule("A MOVE NO LARGER THAN AN ORDINARY SESSION IS NOT DRAWN AS A STEP", model(c, term(0.02)).report.step === false && model(c, term(0.02)).report.code === "small");
    const history = (whens, when = "unknown") => ({ next: { when }, events: whens.map((w, i) => ["202" + (6 - (i >> 2)) + "-0" + (9 - 2 * (i % 4)) + "-20", w]) }), P = "postmarket", A = "premarket";
    rule("A NAME THAT HAS REPORTED AFTER THE CLOSE FOUR TIMES RUNNING IS TAKEN TO DO SO AGAIN; THREE, OR A MIXTURE, SAY NOTHING", M.usualTime(history([P, P, P, P, A])) === P && M.usualTime(history([A, A, A, A])) === A && M.usualTime(history([P, P, P])) === null && M.usualTime(history([P, A, P, P])) === null && M.usualTime(history(["unknown", "unknown", "unknown", "unknown"])) === null && M.usualTime(null) === null);
    rule("AND THE NEWEST FOUR DECIDE, IN WHATEVER ORDER THEY ARE STORED", M.usualTime({ next: { when: "unknown" }, events: history([P, P, P, P, A, A]).events.reverse() }) === P);
    rule("A STATED TIME NEEDS NO HABIT", M.usualTime(history([P, P, P, P], P)) === null && M.usualTime(history([P, P, P, P], A)) === null);
    c.engine.event.jq = 0.069;
    const habit = (usual) => model(c, term(0.06), null, { usual });
    rule("A REPORT USUALLY MADE AFTER THE CLOSE MOVES THE NEXT SESSION, NOT ITS OWN DAY", habit(P).report.session === 26 && habit(P).dates[26] === "2027-01-28" && near(atm(habit(P), 26) - atm(habit(P), 25), 0.06 ** 2, 1e-12) && atm(habit(P), 25) - atm(habit(P), 24) < 0.06 ** 2 / 2 && M.reasons(habit(P)).report.usual === P);
    rule("ONE USUALLY MADE BEFORE THE OPEN MOVES ITS OWN DAY", habit(A).report.session === 25 && habit(null).report.session === 25);
    const one = world("report");
    one.engine.expiries.splice(2, 0, curve("2027-01-26", 24, 313.5, scaled(one.engine.expiries[1].smile.params, 1.06)));
    one.engine.expiries.splice(3, 0, curve("2027-01-27", 25, 313.6, scaled(one.engine.expiries[1].smile.params, 1.5)));
    rule("A REPORT BETWEEN TWO EXPIRIES A SESSION APART IS ALREADY IN THEIR CURVES: NO FIGURE IS CLAIMED FOR IT", ((r) => r.report.step === false && r.report.code === "apart" && r.report.move === null && r.report.share === 1 && near(r.L[25], 1, 1e-15))(model(one)));
    const none = world("report");
    none.engine.event = null;
    rule("A NAME WITH NO REPORT HAS NONE", model(none).report === null);
  }

  {
    const card = world("skew"), day = card.engine.asOf, spot = card.engine.spot, m = model(card), at = (px, more = {}) => model(card, null, { day, px, ...more }), K = [118, 131, 140, 147, 163];
    const same = at(spot), up = at(spot * 1.02), down = at(spot * 0.98), all = [1, 8, 13, 29, 41];
    rule("AT THE PRICE THE OPTIONS WERE READ AT, ON THE DAY THEY WERE READ, NOTHING MOVES", all.every((s) => K.every((k) => near(M.above(same, s, k), M.above(m, s, k), 1e-13))) && same.read.move === 0 && same.asOf === m.asOf);
    rule("WHEN THE STOCK HAS MOVED BY A FACTOR EVERY QUANTILE MOVES BY THAT FACTOR AND NO MORE", [[up, 1.02], [down, 0.98]].every(([q, by]) => all.every((s) => FIX.lines.every((p) => near(M.quantile(q, s, p), by * M.quantile(m, s, p), 1e-12)) && K.every((k) => near(M.above(q, s, k * by), M.above(m, s, k), 1e-12)))));
    rule("SO THE FIELD LEAVES FROM THE CHART'S LAST PRICE: THE NEXT SESSION'S CHANCE THERE IS NEAR A HALF, WHERE CURVES LEFT BEHIND WOULD SAY ONE IN SEVEN", [up, down].every((q) => { const p = M.above(q, 1, q.spot); return near(p, M.above(m, 1, spot), 1e-12) && p > 0.45 && p < 0.55; }) && M.above(m, 1, spot * 1.02) < 0.15);
    rule("IT KEEPS THE DAY AND THE PRICE THE OPTIONS WERE READ AT", up.read.asOf === day && up.read.spot === spot && near(up.read.move, Math.log(1.02), 1e-12) && up.spot === spot * 1.02);
    rule("A STRIKE THAT WAS NOT QUOTED STAYS UNQUOTED WHEN THE STOCK MOVES, AND SO DOES A DISTANCE", all.every((s) => { const a = M.quoted(m, s), u = M.quoted(up, s), d = M.quoted(down, s); return near(u[0], a[0] * 1.02, 1e-12) && near(u[1], a[1], 1e-12) && near(d[0], a[0], 1e-12) && near(d[1], a[1] * 0.98, 1e-12); }));
    rule("A LAST BAR OLDER THAN THE CARD, OR WITH NO PRICE, LEAVES THE CURVES WHERE THEY WERE", [{ day: "2026-12-17", px: 150 }, { day, px: NaN }, { day, px: 0 }, { day: "soon", px: 150 }, {}].every((now) => M.above(model(card, null, now), 8, 140) === M.above(m, 8, 140)));
    const sd = Math.sqrt(atm(m, 1)), far = (z) => at(spot * Math.exp(z * sd));
    rule("A PRICE MORE THAN FOUR SESSIONS' DEVIATIONS AWAY IS NOT CARRIED TO, AND THE REASON IS SAID", far(3.9).ok && far(-3.9).ok && [far(4.1), far(-4.1), at(spot / 2)].every((q) => q.ok === false && q.why === "moved" && M.reasons(q).why === M.ODDS_WHY.moved && q.left.length === 0));
  }
  {
    const card = world("report"), m = model(card), later = (day, left = 0) => { const day1 = Date.parse(day + "T21:00:00Z"); return model(card, undefined, { day, px: Math.exp(m.lnF[m.dates.indexOf(day)]), at: day1 - left * 23400000 }); };
    const one = later("2026-12-22"), half = later("2026-12-22", 0.5);
    rule("ON THE DAY THE LAST SOUND EXPIRY FALLS THERE IS NOTHING LEFT TO DRAW, AND THAT IS WHAT IT SAYS; A SESSION BEFORE THERE IS ONE SLOT", ((q, r) => q.ok === false && q.why === "past" && M.reasons(q).why === M.ODDS_WHY.past && r.ok && r.last === 1)(later(m.dates[m.last]), later(m.dates[m.last - 1])));
    rule("THE VARIANCE OF SESSIONS ALREADY TRADED IS SPENT, AT THE MONEY SESSION BY SESSION", one.dates[0] === "2026-12-22" && one.last === m.last - 2 && [1, 5, 11, 20, 23, 25].every((t) => near(atm(one, t), atm(m, t + 2) - atm(m, 2), 1e-14)));
    rule("AN OPEN SESSION HAS SPENT ITS SHARE", [1, 5, 20, 25].every((t) => near(atm(half, t), atm(m, t + 2) - (atm(m, 1) + atm(m, 2)) / 2, 1e-14)));
    rule("BEFORE THE OPEN IT HAS SPENT NOTHING", near(atm(later("2026-12-22", 1.2), 3), atm(m, 5) - atm(m, 1), 1e-14));
    rule("THE REPORT KEEPS ITS DATE AND ITS WHOLE MOVE", one.report.session === 23 && one.dates[23] === "2027-01-27" && one.report.step && near(atm(one, 23) - atm(one, 22), 0.069 ** 2, 1e-12));
    const after = later("2027-01-27"), morning = later("2027-01-27", 0.9);
    rule("A REPORT ONCE TRADED IS NEITHER AHEAD NOR PRICED", after.report === null && morning.report === null && near(atm(after, 1), atm(m, 26) - atm(m, 25), 1e-14) && near(atm(morning, 1), atm(after, 1), 1e-12));
    rule("AN EXPIRY ON THE LAST BAR'S DAY IS OVER", later("2027-01-08").knots.map((q) => q.expiry).join() === "2027-01-22,2027-01-29" && later("2027-01-29").ok === false);
    rule("THE LAST SESSION OF AN INSTANT IS THE ONE THAT HAS OPENED", M.lastSession(Date.parse("2026-12-21T14:29:00Z")) === "2026-12-18" && M.lastSession(Date.parse("2026-12-21T14:30:00Z")) === "2026-12-21" && M.lastSession(Date.parse("2026-12-25T18:00:00Z")) === "2026-12-24" && M.lastSession(Date.parse("2026-12-20T12:00:00Z")) === "2026-12-18" && M.lastSession(NaN) === null);
  }

  {
    const c = world("skew"), e = c.engine.expiries;
    e[1].smile.rmseIvPts = 9;
    let m = model(c);
    rule("A CURVE THE GATE WITHHOLDS IS LEFT OUT WITH THE GATE'S OWN REASON", m.knots.length === 2 && m.left.length === 1 && m.left[0].code === "loose" && m.left[0].why === smileGate(e[1].smile).why && m.left[0].expiry === "2027-01-15");
    const lo = m.knots[0], hi = m.knots[1], k = 0.05, L = (18 - 8) / (41 - 8), v = (1 - L) * sviAt(lo.p, k) + L * sviAt(hi.p, k), h = 1e-5;
    const F = Math.exp(m.lnF[18]), price = (K) => { const x = Math.log(K / F), w = (1 - L) * sviAt(lo.p, x) + L * sviAt(hi.p, x), s = Math.sqrt(w); return F * normCdf(-x / s + s / 2) - K * normCdf(-x / s - s / 2); };
    const K = F * Math.exp(k);
    rule("AND THE FIELD RUNS STRAIGHT ACROSS IT BETWEEN ITS SOUND NEIGHBOURS", v > 0 && Math.abs(M.above(m, 18, K) + (price(K * (1 + h)) - price(K * (1 - h))) / (2 * h * K)) < 1e-7);
    e[2].smile.method = "flat";
    m = model(c);
    rule("NOTHING IS DRAWN PAST THE LAST SOUND EXPIRY", m.last === 8 && M.above(m, 9, 140) === null && M.drawn(m, 9) === false);
    e[0].smile.n = 1;
    m = model(c);
    rule("WITH NO SOUND CURVE THERE IS NO FIELD, AND IT SAYS WHY", m.ok === false && m.why === "none" && m.left.length === 3 && M.reasons(m).why.length > 10 && M.above(m, 1, 140) === null && M.horizonOf(m, null) === null);
    const x = world("skew");
    x.engine.expiries[1].smile.method = "mixture";
    x.engine.expiries[1].T = 0.0767;
    x.engine.expiries[1].smile.params = { J: 0.061 };
    rule("A TWO-OUTCOME FIT THAT CANNOT BE READ IS LEFT OUT AND NAMED", model(x).left[0].code === "mixture" && model(x).knots.length === 2 && model(x).twos.length === 0);
    const y = world("skew");
    y.engine.expiries[1].sessions = 19;
    rule("AN EXPIRY WHOSE SESSION COUNT IS NOT THE CALENDAR'S IS LEFT OUT", model(y).left.map((q) => q.code).join() === "clock");
    const z = world("skew");
    delete z.engine.expiries[1].smile.params.rho;
    rule("A CURVE THAT CANNOT BE READ IS LEFT OUT", model(z).left[0].code === "shape");
    const past = world("skew");
    past.engine.expiries.unshift(curve("2026-12-18", 0, 140, LEVEL));
    rule("AN EXPIRY ON THE CARD'S OWN SESSION IS NOT AHEAD", model(past).knots.length === 3);
  }

  {
    const h = FIX.withheld;
    let m = model(copy(h.between.card));
    rule("TWO SOUND CURVES CAN IMPLY A NEGATIVE DENSITY BETWEEN THEM (THE ORACLE SAYS SO), AND THAT STRETCH IS WITHHELD", h.between.why.density < 0 && m.ok && m.held[1] === "density" && M.above(m, 20, h.between.why.K) === null && M.quantile(m, 20, 0.5) === null && M.drawn(m, 20) === false && Number.isNaN(M.column(m, 20, Float64Array.of(100), new Float64Array(1))[0]) && M.quoted(m, 20) === null);
    rule("THE EXPIRIES AT ITS ENDS ARE STILL DRAWN", [12, 13, 27].every((t) => { const p = M.above(m, t, 100); return p > 0.1 && p < 0.9 && M.drawn(m, t); }));
    rule("A WITHHELD STRETCH NAMES ITS TWO EXPIRIES AND THE REASON", JSON.stringify(M.reasons(m).held.map((q) => [q.from, q.to, q.code])) === JSON.stringify([["2027-01-08", "2027-01-29", "density"]]));
    m = model(copy(h.crossed.card));
    rule("A STRETCH WHOSE CURVES CROSS IS WITHHELD", h.crossed.why.far < h.crossed.why.near && m.held[1] === "cross" && M.above(m, 20, 100) === null && M.above(m, 27, 100) > 0);
    const today = (q) => model(copy(q.card), undefined, { day: q.card.engine.asOf, px: q.card.engine.spot * 1.002, at: Date.parse(q.card.engine.asOf + "T21:00:00Z") });
    const later = today(h.between), over = today(h.crossed), bent = today(h.bent);
    rule("AND THE PAGE, WHICH ALWAYS HANDS OVER ITS OWN LAST PRICE, WITHHOLDS THE SAME STRETCHES", later.read.move !== 0 && later.held[1] === "density" && M.above(later, 20, 100) === null && M.drawn(later, 20) === false && Number.isNaN(M.glow(later, 19.5, Float64Array.of(100), new Float64Array(1))[0]) && over.held[1] === "cross" && M.above(over, 20, 100) === null && M.above(over, 27, 100) > 0 && bent.left.some((q) => q.code === "density") && bent.knots.length === 1);
    m = model(copy(h.bent.card));
    rule("A GATE-SOUND CURVE WITH A NEGATIVE DENSITY OF ITS OWN IS LEFT OUT", h.bent.why.density < 0 && m.left.length === 1 && m.left[0].code === "density" && m.left[0].expiry === "2027-01-08" && m.knots.length === 1);
    const notch = { engine: { asOf: "2026-12-18", spot: 100, expiries: [curve("2027-01-08", 13, 100.2, { a: -0.0034, b: 0.184, rho: 0.43, m: 0.128, sigma: 0.0188 })] } };
    rule("A CURVE WHOSE VARIANCE DIPS BELOW ZERO IN A NARROW NOTCH IS LEFT OUT", model(notch).ok === false && model(notch).left[0].code === "density");
  }

  {
    const c = world("skew"), m = model(c), edge = (s, k) => Math.exp(m.lnF[s] + k);
    const at = M.quoted(m, 18), mid = M.quoted(m, 13), first = M.quoted(m, 3);
    rule("AT AN EXPIRY THE QUOTED RANGE IS ITS OWN", near(at[0], edge(18, -0.52), 1e-12) && near(at[1], edge(18, 0.33), 1e-12));
    rule("BETWEEN TWO EXPIRIES IT IS WHAT BOTH QUOTE", near(mid[0], edge(13, -0.31), 1e-12) && near(mid[1], edge(13, 0.24), 1e-12));
    rule("BEFORE THE FIRST EXPIRY IT IS THE FIRST EXPIRY'S", near(first[0], edge(3, -0.31), 1e-12) && near(first[1], edge(3, 0.24), 1e-12));
    c.engine.expiries[1].smile.method = "essvi-interp";
    c.engine.expiries[1].smile.kq = [-0.01, 0.01];
    c.engine.expiries[1].smile.n = 2;
    const j = M.quoted(model(c), 18);
    rule("AND IT IS NAMED APART FROM THE FITTED ONES", ((r) => r.joined.join() === "2027-01-15" && r.used.join() === "2026-12-31,2027-02-19")(M.reasons(model(c))));
    rule("AN EXPIRY JOINED FROM ITS NEIGHBOURS TAKES WHAT BOTH NEIGHBOURS QUOTE", near(j[0], edge(18, -0.31), 1e-12) && near(j[1], edge(18, 0.24), 1e-12));
    delete c.engine.expiries[0].smile.kq;
    rule("A CURVE THAT STATES NO QUOTED RANGE CANNOT SHOW WHAT WAS QUOTED: IT IS LEFT OUT, AND SO IS ONE JOINED TO IT", ((q) => q.knots.length === 1 && q.left.map((x) => x.code).join() === "narrow,narrow" && M.quoted(q, 41) !== null)(model(c)));
  }

  {
    const kq = (lo, hi, more = {}) => ({ engine: { asOf: "2026-12-18", spot: 100, expiries: [curve("2027-01-15", 18, 100, scaled(LEVEL, 0.7), { kq: [lo, hi], ...more }), curve("2027-01-29", 27, 100, LEVEL)] } });
    const full = model(kq(-0.3, 0.25)), Q = (p) => Math.log(M.quantile(full, 18, p) / 100), lo25 = Q(0.25), hi25 = Q(0.75);
    rule("A CURVE WHOSE QUOTES REACH ITS OWN 25% AND 75% PRICES IS KEPT, ONE THAT STOPS SHORT ON EITHER SIDE IS LEFT OUT AND SAYS WHY", model(kq(lo25 - 1e-4, hi25 + 1e-4)).knots.length === 2 && [[lo25 + 1e-4, hi25 + 1e-4], [lo25 - 1e-4, hi25 - 1e-4], [-0.004, 0.004]].every(([a, b]) => { const q = model(kq(a, b)); return q.knots.length === 1 && q.left[0].code === "narrow" && q.left[0].expiry === "2027-01-15" && q.left[0].why === M.ODDS_WHY.narrow; }));
    const none = kq(-0.004, 0.004);
    none.engine.expiries[1].smile.kq = [-0.004, 0.004];
    rule("A NAME WITH NO CURVE LEFT HAS NO FIELD, AND ONE SENTENCE SAYS SO", ((q) => q.ok === false && q.why === "none" && q.left.length === 2 && M.horizonOf(q, null) === null && M.rungs(q, 18).length === 0)(model(none)));
    const miss = (rmseIvPts, fitInTwoSided, atmIv = 0.14, gate = () => ({ state: "sound", sound: true }), form = {}) => M.oddsModel(kq(-0.3, 0.25, { rmseIvPts, fitInTwoSided, atmIv, ...form }), { smileGate: gate }).left.map((q) => q.code).join();
    const bent = { method: "curve", base: "essvi", knots: [-11, ...Array(23).fill(0)] };
    rule("A CURVE THAT MISSES MOST OF ITS OWN TWO-SIDED QUOTES BY MORE THAN EIGHT HUNDREDTHS OF ITS LEVEL IS LEFT OUT", miss(1.84, 0.1) === "misses" && miss(1.13, 0.49) === "misses");
    rule("ONE THAT IS CLOSE FOR ITS LEVEL, OR INSIDE HALF OF THEM, STAYS, AND A CARD THAT STATES NEITHER FAILS NOTHING", miss(1.11, 0.1) === "" && miss(1.84, 0.5) === "" && miss(1.84, 0.1, 0.5) === "" && miss(1.84, undefined) === "" && miss(1.84, 0.1, null) === "");
    rule("THE SITE'S OWN GATE WITHHOLDS SUCH A QUOTED CURVE FIRST, BY THE SAME EIGHT HUNDREDTHS", miss(1.84, 0.1, 0.14, smileGate, bent) === "loose" && miss(1.11, 0.1, 0.14, smileGate, bent) === "" && miss(1.84, 0.1, 0.5, smileGate, bent) === "");
    rule("A SLICE IT JUDGES AS IT DID BEFORE THERE WERE CURVES, SO THE LINE OF THE ODDS LEAVES THAT ONE OUT", miss(1.84, 0.1, 0.14, smileGate) === "misses" && miss(1.11, 0.1, 0.14, smileGate) === "" && miss(3.1, 0.1, 0.5, smileGate) === "loose");
  }

  {
    const wave = (by) => [-11, ...Array.from({ length: 23 }, (_, i) => Math.round(by * Math.sin(i / 3.2)))], T = [0.0767, 0.115];
    const card = { engine: { asOf: "2026-12-18", spot: 100, expiries: [["2027-01-15", 18, 100.2, 0.7, 150], ["2027-01-29", 27, 100.4, 1, -120]].map(([d, s, F, by, bend], i) => ({ ...curve(d, s, F, scaled(LEVEL, by), { method: "curve", base: "essvi", knots: wave(bend), fitInTwoSided: 1, twoSided: 21 }), T: T[i] })) } };
    const m = model(card), S = card.engine.expiries.map(sliceFromSummary), plain = model({ engine: { ...card.engine, expiries: card.engine.expiries.map((e) => ({ ...e, smile: { ...e.smile, method: "essvi" } })) } });
    rule("AN EXPIRY WITH A CURVE OF ITS OWN IS IN THE FIELD", m.ok && m.knots.length === 2 && !m.left.length);
    if (m.ok && m.knots.length === 2) {
      const Ks = Float64Array.from({ length: 41 }, (_, i) => 80 + i), blank = () => new Float64Array(Ks.length), col = M.column(m, 18, Ks, blank());
      const truth = (s, K) => { const L = m.L[s], hi = S[m.seg[s]], lo = s === 27 ? null : S[0], k = Math.log(K) - m.lnF[s], h = 1e-4, w = (x) => (s === 18 || !lo ? sliceTotalVariance(s === 18 ? S[0] : hi, x) : (1 - L) * sliceTotalVariance(lo, x) + L * sliceTotalVariance(hi, x)); const v = w(k), d = (w(k + h) - w(k - h)) / (2 * h), e = (w(k + h) - 2 * v + w(k - h)) / (h * h), r = Math.sqrt(v), z = -k / r - r / 2, n = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); return { p: normCdf(z) - n * d / (2 * r), g: ((1 - k * d / (2 * v)) ** 2 - d * d / 4 * (1 / v + 0.25) + e / 2) * n / r }; };
      rule("ON ITS OWN DAY THE CHANCE IS THE STORED CURVE'S OWN, NOT THE SLICE UNDER IT", [...Ks].every((K, i) => near(M.above(m, 18, K), 1 - riskNeutralCdf(S[0], K), 1e-9) && near(col[i], 1 - riskNeutralCdf(S[0], K), 1e-9)) && [...Ks].some((K) => Math.abs(M.above(m, 18, K) - M.above(plain, 18, K)) > 1e-3));
      rule("BETWEEN TWO CURVES THE VARIANCES BLEND BY THE CLOCK, IN THE CHANCES, THE COLUMN, THE DENSITY AND THE LIGHT", [21, 24, 27].every((s) => { const c = M.column(m, s, Ks, blank()), l = M.glow(m, s, Ks, blank()); return [...Ks].every((K, i) => { const y = truth(s, K); return near(M.above(m, s, K), y.p, 2e-6) && near(c[i], y.p, 2e-6) && near(M.density(m, s, K) * K, y.g, 2e-4) && near(l[i], y.g, 2e-4); }); }));
      rule("A QUANTILE OF A CURVE IS WHERE ITS CHANCE IS THAT LINE", [18, 22, 27].every((s) => M.ODDS.LINES.every((p) => near(M.above(m, s, M.quantile(m, s, p)), 1 - p, 1e-9))));
      const on = M.oddsModel(card, { smileGate, term: null, now: { day: "2026-12-23", px: 101, at: null } }), off = M.oddsModel({ engine: { ...card.engine, expiries: card.engine.expiries.map((e) => ({ ...e, smile: { ...e.smile, method: "essvi" } })) } }, { smileGate, term: null, now: { day: "2026-12-23", px: 101, at: null } });
      rule("A CURVE IS CARRIED TO TODAY'S PRICE WITH ITS SPENT VARIANCE TAKEN OUT, AS A SLICE IS", on.ok && off.ok && on.last === off.last && near(M.spreadAt(on, on.last), M.spreadAt(off, off.last), 5e-3) && M.spreadAt(on, on.last) < M.spreadAt(m, 27) * 0.96);
      const bent = { read: (j, k) => sliceTotalVariance(S[j], k), id: "stored curves" }, off18 = [86, 92, 108].map((K) => Math.abs(M.touch(m, 18, K) - walked(m, 18, K, bent))).concat(Math.abs(M.touch(m, 24, 90) - walked(m, 24, 90, bent)));
      rule("TOUCHING A PRICE ON THE WAY IS WALKED ON THE STORED CURVES TOO (" + off18.map((q) => (100 * q).toFixed(1)).join(", ") + " points apart)", off18.every((q) => q < 0.013) && [86, 92, 108].some((K) => Math.abs(M.touch(m, 18, K) - M.touch(plain, 18, K)) > 5e-3));
      const day = { day: "2027-01-15", px: 101, at: Date.UTC(2027, 0, 15, 18) }, ends = M.oddsModel(card, { smileGate, term: null, now: day }), share = (Date.UTC(2027, 0, 15, 21) - day.at) / 234e5, price = (K) => { const v = Math.sqrt(ends.today.share * sliceTotalVariance(S[0], Math.log(K / 101))), d = Math.log(101 / K) / v + v / 2; return 101 * normCdf(d) - K * normCdf(d - v); };
      rule("WHAT IS LEFT OF TODAY IS READ FROM A STORED CURVE TOO", ends.today !== null && ends.today.share > 0 && ends.today.share < share && [96, 100, 101, 103, 107].every((K) => Math.abs(M.above(ends, 0, K) - (price(K * 0.99998) - price(K * 1.00002)) / (0.00004 * K)) < 2e-6));
      const broken = JSON.parse(JSON.stringify(card)); broken.engine.expiries[0].smile.knots = ["x"];
      rule("A CODE THAT CANNOT BE READ FALLS BACK TO THE SLICE", ((q) => q.ok && q.knots.length === 2 && near(M.above(q, 18, 101), M.above(plain, 18, 101), 1e-12))(model(broken)));
    }
  }

  {
    const card = { engine: { asOf: "2026-12-18", spot: 100, expiries: [curve("2027-01-15", 18, 100.2, scaled(LEVEL, 0.7), { kq: [-0.075, 0.047] })] } }, m = model(card), r = M.rungs(m, 18), P = (K) => M.above(m, 18, K);
    rule("A PRICE PAST THE LAST QUOTED STRIKE IS NEVER PRINTED AS ODDS: THE LAST QUOTE STANDS THERE WITH ITS OWN CHANCE", r.filter((q) => q.last).length === 2 && r[0].last && r[0].px === 105 && r.at(-1).last && r.at(-1).px === 93 && r.every((q) => near(q.p, P(q.px), 1e-12)) && r[0].p > 0.05 && r.at(-1).p < 0.95);
    rule("THE PRICES INSIDE KEEP THEIR OWN CHANCES, AND THE LADDER FALLS IN PRICE AS THE CHANCE RISES", r.filter((q) => !q.last).map((q) => q.p).join() === "0.25,0.5,0.75" && r.every((q, i) => !i || (q.px < r[i - 1].px && q.p > r[i - 1].p)));
    const wide = model({ engine: { asOf: "2026-12-18", spot: 100, expiries: [curve("2027-01-15", 18, 100.2, scaled(LEVEL, 0.7))] } });
    const beside = Array.from({ length: 60 }, (_, i) => 0.03 + i * 0.001).map((u) => model({ engine: { asOf: "2026-12-18", spot: 100, expiries: [curve("2027-01-15", 18, 100.2, scaled(LEVEL, 0.7), { kq: [-0.075, u] })] } })).filter((x) => x.ok).map((x) => ({ x, p: M.above(x, 18, M.quoted(x, 18)[1]) }));
    rule("A LAST QUOTE WITHIN TWO POINTS OF A LINE STANDS IN ITS PLACE, AND ONE FARTHER OFF BESIDE IT", beside.some((q) => q.p > 0.234 && q.p < 0.249) && beside.some((q) => q.p < 0.225 && q.p > 0.1) && beside.every(({ x }) => { const r = M.rungs(x, 18), top = r[0], next = r[1]; return !top.last || next.last || next.p - top.p >= 0.02 - 1e-12; }) && beside.filter((q) => q.p < 0.225 && q.p > 0.1).every(({ x }) => M.rungs(x, 18).filter((q) => !q.last && near(q.p, 0.25, 1e-12)).length === 1));
    rule("WITH QUOTES TO SPARE THE FIVE PRICES ARE THE FIVE CHANCES", M.rungs(wide, 18).length === 5 && M.rungs(wide, 18).every((q, i) => !q.last && q.p === M.ODDS.LINES[i] && near(q.px, M.quantile(wide, 18, 1 - q.p), 1e-12)));
    rule("INSIDE MEANS UP TO THE LAST STRIKE ITSELF, WHICH THE CARRY DOES NOT DISOWN", M.inside(m, 18, 105) && M.inside(m, 18, 93) && !M.inside(m, 18, 106.5) && !M.inside(m, 18, 91.5) && !M.inside(m, 18, NaN) && ((c) => M.inside(c, 18, 105) && M.rungs(c, 18)[0].px === 105)(model(card, undefined, { day: "2026-12-18", px: 99.7 })));
    rule("A STRIKE IS READ BACK FROM ITS ROUNDED DISTANCE", M.strikeNear(64.97) === 65 && M.strikeNear(200.03) === 200 && M.strikeNear(12.503) === 12.5 && M.strikeNear(57.52) === 57.5 && M.strikeNear(133.24) === 133.24 && M.strikeNear(0.31) === 0.31);
    const gone = model(card, undefined, { day: "2026-12-21", px: 101, at: Date.parse("2026-12-21T21:00:00Z") }), same = model(card, undefined, { day: "2026-12-18", px: 101 });
    rule("A PRICE IS TAKEN BACK TO THE PRICE THE QUOTES WERE READ AT BEFORE IT IS HELD TO THEM, AND NOT AT ALL ONCE A SESSION HAS PASSED", near(M.atRead(same, 105), 105 / 1.01, 1e-12) && near(M.atRead(m, 105), 105, 1e-15) && M.atRead(gone, 105) === null && M.atRead(same, 0) === null);
  }

  {
    const card = { engine: { asOf: "2026-12-18", spot: 60, rate: { r: 0.0431 }, expiries: [curve("2026-12-24", 4, 60.04, scaled(LEVEL, 0.2)), curve("2027-01-08", 13, 59.6, scaled(LEVEL, 0.6)), curve("2027-01-29", 27, 59.75, LEVEL)] } };
    const plain = model(card), m = model(card, undefined, null, { ex: "2026-12-31" }), grown = (a, b) => (0.0431 * ((Date.parse(b) - Date.parse(a)) / 864e5)) / 365;
    const s = m.dates.indexOf("2026-12-31"), F = (t) => m.lnF[t], drop = Math.log(59.6 / 60.04) - grown("2026-12-24", "2027-01-08");
    rule("THE DIVIDEND FALLS ON ITS EX-DATE: THE FORWARD GROWS AT THE RATE BEFORE IT AND AFTER IT", s === 8 && m.ex.session === 8 && near(m.ex.fall, drop, 1e-14) && near(F(7) - F(4), grown("2026-12-24", m.dates[7]), 1e-14) && near(F(8) - F(7), grown(m.dates[7], m.dates[8]) + drop, 1e-14) && near(F(12) - F(8), grown(m.dates[8], m.dates[12]), 1e-14));
    rule("AND EVERY EXPIRY KEEPS ITS OWN FORWARD", [4, 13, 27].every((t) => m.lnF[t] === plain.lnF[t]) && m.lnF.slice(14).every((v, i) => v === plain.lnF[14 + i]));
    rule("THE SESSION BEFORE IT IS READ WITHOUT THE DROP, THE DAY ITSELF WITH IT", M.above(m, 7, 60) > M.above(plain, 7, 60) + 0.02 && M.above(m, 8, 60) < M.above(plain, 8, 60) - 0.005);
    rule("NO DATE, A DATE BEHIND, OR A FORWARD THAT DOES NOT FALL CHANGES NOTHING", [null, "2026-12-18", "2026-11-30", "2027-01-20", "soon"].every((ex) => ((q) => q.ex === null && q.lnF.every((v, i) => v === plain.lnF[i]))(model(card, undefined, null, { ex }))));
    const centre = (t) => { const K = Float64Array.from({ length: 6000 }, (_, i) => 30 * Math.pow(4, i / 6000)), g = M.glow(m, t, K, new Float64Array(6000)); let a = 0, b = 0; g.forEach((v, i) => { a += v; b += v * Math.log(K[i]); }); return b / a; };
    rule("ITS LIGHT DROPS AS THE DAY BEGINS, NOT THROUGH IT", centre(7.02) - centre(7) < 0.9 * drop && Math.abs(centre(8) - centre(7.02)) < 0.2 * Math.abs(drop));
    const past = model(card, undefined, { day: "2026-12-31", px: 59.5, at: Date.parse("2026-12-31T21:00:00Z") }, { ex: "2026-12-31" }), before = model(card, undefined, { day: "2026-12-30", px: 60, at: Date.parse("2026-12-30T21:00:00Z") }, { ex: "2026-12-31" });
    rule("ONCE GONE EX IT IS BEHIND; THE NIGHT BEFORE IT IS ONE SESSION AHEAD", past.ex === null && before.ex.session === 1 && near(before.lnF[1] - before.lnF[0], grown("2026-12-30", "2026-12-31") + drop, 1e-13) && near(past.lnF[2] - past.lnF[0], grown("2026-12-31", past.dates[2]), 1e-13));
  }

  {
    const w = world("report"), e = w.engine.expiries, params = { J: 0.061, sigmaD: 0.3 };
    e.splice(3, 0, { ...curve("2027-02-05", 32, 313.9, {}), T: 49 / 365 });
    e[3].smile = { method: "mixture", params, n: 21, dk: 0.02, rmseIvPts: 0.4, kq: [-0.4, 0.3] };
    const m = model(w), slice = sliceFromSummary(e[3]);
    let gap = 0, mass = 0, back = 0;
    if (m.twos.length) {
      for (let K = 250; K <= 560; K += 7) gap = Math.max(gap, Math.abs(M.above(m, 32, K) - (1 - riskNeutralCdf(slice, K))));
      for (let i = 0; i < 6000; i++) { const K = 120 * Math.pow(10, (i + 0.5) / 6000); mass += M.density(m, 32, K) * K * (Math.LN10 / 6000); }
      for (const p of M.ODDS.LINES) back = Math.max(back, Math.abs(M.above(m, 32, M.quantile(m, 32, 1 - p)) - p));
    }
    rule("AN EXPIRY FITTED WITH TWO OUTCOMES ANSWERS FOR ITS OWN DAY WITH THE ENGINE'S OWN DISTRIBUTION", m.twos.length === 1 && gap < 1e-12 && near(mass, 1, 1e-6) && back < 1e-12 && m.left.map((q) => q.code).join() === "mixture");
    const near2 = world("report"), g = near2.engine.expiries, own = { J: 0.12, sigmaD: 0.26 };
    g.splice(1, 0, { ...curve("2027-01-15", 18, 313.2, {}), T: 28 / 365 });
    g[1].smile = { method: "mixture", params: own, n: 21, dk: 0.02, rmseIvPts: 0.4, kq: [-0.4, 0.3] };
    const inner = model(near2), plain = model(world("report")), K = Float64Array.from({ length: 400 }, (_, i) => 230 * Math.pow(2.6, i / 399)), lit = (z, t) => M.glow(z, t, K, new Float64Array(400)), worst = (a, f) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - f(K[i], i))), 0);
    rule("ON THAT DAY THE LIGHT IS THOSE TWO OUTCOMES' OWN DENSITY, WITH TWO HUMPS", inner.twos.length === 1 && worst(lit(inner, 18), (v) => M.density(inner, 18, v) * v) < 1e-12 && (() => { const a = lit(inner, 18), top = a.indexOf(Math.max(...a)), mid = K.findIndex((v) => v > Math.exp(inner.twos[0].lnF)); return a[top] > 1.2 * a[mid] && Math.abs(top - mid) > 20; })());
    rule("IT ARRIVES THERE THROUGH THAT SESSION AND IS GONE WITH THE NEXT", worst(lit(inner, 17.5), (v, i) => 0.5 * lit(plain, 17.5)[i] + 0.5 * M.density(inner, 18, v) * v) < 1e-12 && [16.9, 17, 18.01, 19].every((t) => worst(lit(inner, t), (_, i) => lit(plain, t)[i]) < 1e-15) && [17.3, 18].every((t) => { const n = 12000, x = Float64Array.from({ length: n }, (_, i) => 20 * Math.pow(400, (i + 0.5) / n)); return Math.abs(M.glow(inner, t, x, new Float64Array(n)).reduce((a, v) => a + v, 0) * (Math.log(400) / n) - 1) < 1e-6; }));
    rule("AND FOR NO OTHER: THE FIELD BESIDE IT IS WHAT IT WAS", M.reachOf(m, null) === 27 && M.above(m, 31, 312) === null && M.above(m, 33, 312) === null && M.horizonOf(m, "2027-02-05").expiry === "2027-01-29" && M.datesOf(m).map((q) => q.expiry).join() === "2027-01-08,2027-01-22,2027-01-29,2027-02-05");
  }

  {
    let worst = 0, meets = 0, flat = 0, steps = 0;
    for (const name of ["flat", "skew", "report", "early", "carried"]) {
      const w = FIX.worlds.find((x) => x.name === name), m = model(w.card, undefined, w.now);
      for (const t of [0.4, 1.7, 3.25, m.last - 0.5]) {
        const s = Math.ceil(t), f = t - s + 1, j = m.seg[s], lo = j ? m.knots[j - 1] : null, first = lo ? lo.s : 0, leap = m.report && m.report.share && m.report.session === s ? m.report.share : 0, L0 = s - 1 === first ? 0 : m.L[s - 1], L = L0 + leap + f * (m.L[s] - L0 - leap);
        const at = (x) => (lo ? (1 - L) * sviAt(lo.p, x) : 0) + L * sviAt(m.knots[j].p, x), F = Math.exp(m.lnF[s - 1] + f * (m.lnF[s] - m.lnF[s - 1])), call = (K) => { const k = Math.log(K / F), sd = Math.sqrt(at(k)); return F * normCdf(-k / sd + sd / 2) - K * normCdf(-k / sd - sd / 2); };
        for (const u of [0.94, 1, 1.05]) { const K = F * u, h = K * 2e-4, second = (call(K + h) - 2 * call(K) + call(K - h)) / (h * h), got = M.glow(m, t, Float64Array.of(K), new Float64Array(1))[0] / K; worst = Math.max(worst, Math.abs(got / second - 1)); }
      }
      for (const s of [1, 2, m.last]) for (const u of [0.92, 1, 1.06]) { const K = Math.exp(m.lnF[s]) * u; meets = Math.max(meets, Math.abs(M.glow(m, s, Float64Array.of(K), new Float64Array(1))[0] / (M.density(m, s, K) * K) - 1)); }
    }
    rule("THE LIGHT IS THE DENSITY, THE SECOND DERIVATIVE OF THE BLACK PRICE, ALSO INSIDE A SESSION", worst < 2e-3);
    rule("AND AT A CLOSE IT IS THE PRINTED FIELD'S OWN DENSITY", meets < 1e-12);
    const m = model(world("report")), wide = (t) => { const K = Float64Array.from({ length: 4000 }, (_, i) => 150 * Math.pow(6, i / 4000)), g = M.glow(m, t, K, new Float64Array(4000)); let a = 0, b = 0, c = 0; g.forEach((v, i) => { const k = Math.log(K[i]); a += v; b += v * k; c += v * k * k; }); return c / a - (b / a) ** 2; };
    rule("THE REPORT OPENS THE LIGHT AT THE START OF ITS SESSION, NOT ACROSS IT", wide(24.02) - wide(24) > 0.8 * 0.069 ** 2 && wide(25) - wide(24.02) < 0.3 * 0.069 ** 2);
    rule("BEFORE THE FIRST CLOSE IT IS NARROWER THAN AT IT, AND IT STARTS FROM NOTHING", wide(0.25) < 0.4 * wide(1) && Number.isNaN(M.glow(m, 0, Float64Array.of(312), new Float64Array(1))[0]) && Number.isNaN(M.glow(m, m.last + 0.01, Float64Array.of(312), new Float64Array(1))[0]) && M.above(m, 1.5, 312) === null);
    rule("EVERY COLUMN HOLDS THE SAME LIGHT: IT SPREADS, AND SO IT DIMS", [0.5, 4, 13, 24.5, 27].every((t) => { const n = 12000, K = Float64Array.from({ length: n }, (_, i) => 20 * Math.pow(400, (i + 0.5) / n)), g = M.glow(m, t, K, new Float64Array(n)); return Math.abs(g.reduce((a, v) => a + v, 0) * (Math.log(400) / n) - 1) < 1e-6; }));
    rule("ITS UNIT IS THE FAR END'S OWN DEVIATION", near(M.spreadAt(m, 27), Math.sqrt(sviAt(m.knots[2].p, 0)), 1e-14) && M.spreadAt(m, 0) === null);
  }

  {
    const c = { engine: { asOf: "2026-12-18", spot: 100, expiries: [curve("2026-12-28", 5, 100, scaled(LEVEL, 0.2)), curve("2027-01-15", 18, 100, scaled(LEVEL, 0.7)), curve("2027-01-29", 27, 100, LEVEL), curve("2027-02-19", 41, 100, scaled(LEVEL, 1.6))] } }, m = model(c);
    const h = (x) => { const q = M.horizonOf(m, x); return q && q.expiry; };
    rule("THE FIELD SPEAKS OF THE DATE THE READER CHOSE, HOWEVER NEAR", h("2026-12-28") === "2026-12-28" && h("2027-01-15") === "2027-01-15" && h("2027-02-19") === "2027-02-19");
    rule("WITH NONE CHOSEN, OR ONE WITH NO USABLE CURVE, IT IS THE SOUND EXPIRY NEAREST THIRTY SESSIONS", h(null) === "2027-01-29" && h("2030-01-01") === "2027-01-29");
    rule("THE LIGHT RUNS TO THIRTY SESSIONS OR A THIRD PAST THE DATE READ, WHICHEVER IS FARTHER, AND NEVER PAST THE LAST CURVE", M.reachOf(m, M.horizonOf(m, "2026-12-28")) === 27 && M.reachOf(m, null) === 27 && M.reachOf(m, M.horizonOf(m, null)) === 35 && M.reachOf(m, M.horizonOf(m, "2027-02-19")) === m.last && m.last === 41 && M.reachOf(model({}), null) === 0);
    const single = model(world("single"));
    rule("A NAME WITH ONE SOUND EXPIRY DRAWS UP TO IT", single.last === 18 && M.horizonOf(single, null).expiry === "2027-01-15" && M.quantile(single, 9, 0.5) > 0);
    const r = M.reasons(model(world("report")));
    rule("THE REASONS NAME THE EXPIRIES USED AND THE REPORT", JSON.stringify(r.used) === JSON.stringify(["2027-01-08", "2027-01-22", "2027-01-29"]) && r.report.step === true && r.report.move === 0.069 && r.report.date === "2027-01-27" && r.report.why === null && r.left.length === 0 && r.why === null && r.joined.length === 0);
  }

  {
    const w = FIX.worlds.find((x) => x.name === "open"), m = model(w.card, undefined, w.now), e = w.card.engine.expiries[0], S = w.now.px, left = (Date.UTC(2026, 11, 21, 21) - w.now.at) / 234e5;
    const call = (K) => { const v = Math.sqrt(left * sviAt(e.smile.params, Math.log(K / S))), d = Math.log(S / K) / v + v / 2; return S * normCdf(d) - K * normCdf(d - v); }, slope = (K) => (call(K * 0.9999) - call(K * 1.0001)) / (0.0002 * K), Ks = [0.95, 0.98, 1, 1.01, 1.04].map((u) => u * S);
    rule("WHAT IS LEFT OF TODAY IS READ FROM THE EXPIRY THAT ENDS TODAY, WITH THE MINUTES THAT ARE LEFT, FROM THE PRICE NOW", left > 0.2 && left < 0.9 && m.today !== null && m.today.expiry === "2026-12-21" && Ks.every((K) => Math.abs(M.above(m, 0, K) - slope(K)) < 2e-6));
    rule("ITS QUANTILES ARE ITS OWN", FIX.lines.every((p) => near(M.above(m, 0, M.quantile(m, 0, p)), 1 - p, 1e-9)) && Math.abs(Math.log(M.quantile(m, 0, 0.95) / M.quantile(m, 0, 0.05))) < Math.abs(Math.log(M.quantile(m, 1, 0.95) / M.quantile(m, 1, 0.05))));
    const later = { ...w.now, at: Date.UTC(2026, 11, 21, 20, 55) }, shut = { ...w.now, at: Date.UTC(2026, 11, 21, 21, 5) };
    rule("IT NARROWS TO THE PRICE AS THE CLOSE COMES AND IS GONE WITH IT", M.above(model(w.card, undefined, later), 0, S * 1.01) < M.above(m, 0, S * 1.01) && model(w.card, undefined, shut).today === null && M.above(model(w.card, undefined, shut), 0, S) === null);
    rule("A DAY WITH NO EXPIRY OF ITS OWN HAS NONE, NOR HAS THE NIGHT THE CURVES WERE READ", model(world("report"), undefined, { day: "2026-12-21", px: 313, at: w.now.at }).today === null && model(w.card).today === null && M.above(model(w.card), 0, S) === null);
    const lone = copy(w.card);
    lone.engine.expiries = lone.engine.expiries.slice(0, 1);
    const end = model(lone, undefined, w.now);
    rule("ON THE LAST EXPIRY'S OWN DAY THERE IS NO FIELD AHEAD, ONLY WHAT IS LEFT OF TODAY", end.ok === false && end.why === "past" && end.today !== null && near(M.above(end, 0, S * 1.01), M.above(m, 0, S * 1.01), 1e-12) && M.above(end, 1, S) === null);
  }

  {
    const even = model({ engine: { asOf: "2026-12-18", spot: 100, expiries: [curve("2027-01-15", 18, 100, { a: 0.01, b: 0, rho: 0, m: 0, sigma: 0.1 })] } }), sd = 0.1, far = [0.8, 0.9, 0.95, 0.99, 1.01, 1.05, 1.1, 1.2];
    const exact = (K) => { const d2 = Math.log(100 / K) / sd - sd / 2, d1 = d2 + sd; return K > 100 ? normCdf(d2) + (100 / K) * normCdf(d1) : normCdf(-d2) + (100 / K) * normCdf(-d1); };
    rule("TOUCHING A PRICE ON THE WAY, ON A FLAT CURVE, IS THE REFLECTION OF A DRIFTLESS PATH WITHIN A TWENTIETH OF A POINT", far.every((u) => Math.abs(M.touch(even, 18, 100 * u) - exact(100 * u)) < 5e-4));
    const steep = model({ engine: { asOf: "2026-12-18", spot: 700, expiries: [curve("2026-12-31", 8, 700.4, STEEP), curve("2027-01-15", 18, 701, { ...STEEP, a: 0.0005, b: 0.022, sigma: 0.03 })] } }), told = model(world("report")), wide = (q, n, z) => q.spot * Math.exp(z * M.spreadAt(q, n));
    const apart = bad.length ? [] : [[steep, 8, -1.5], [steep, 8, 0.8], [steep, 18, -1.5], [told, 27, -1.2]].map(([q, n, z]) => Math.abs(M.touch(q, n, wide(q, n, z)) - walked(q, n, wide(q, n, z))));
    rule("ON A STEEP CURVE, AND ACROSS A REPORT THAT IS A LEAP, IT IS WHAT WALKS ON THE CURVES' OWN LOCAL VOLATILITY DO (" + apart.map((q) => (100 * q).toFixed(1)).join(", ") + " points apart)", steep.ok && told.report.step && apart.every((q) => q < 0.013));
    const m = model(world("skew")), S = m.spot, up = Array.from({ length: 30 }, (_, i) => S * (1 + 0.01 * i)), down = Array.from({ length: 30 }, (_, i) => S * (1 - 0.01 * i));
    rule("IT IS CERTAIN AT THE PRICE AND FALLS WITH THE DISTANCE, EITHER WAY", [8, 13, 18, 41].every((s) => M.touch(m, s, S) === 1 && [up, down].every((side) => side.every((K, i) => i === 0 || (M.touch(m, s, K) <= M.touch(m, s, side[i - 1]) + 1e-12 && M.touch(m, s, K) > 0)))));
    rule("IT IS NEVER LESS THAN THE CHANCE OF FINISHING THERE", [8, 13, 18, 41].every((s) => up.slice(1).every((K) => M.touch(m, s, K) >= M.above(m, s, K)) && down.slice(1).every((K) => M.touch(m, s, K) >= 1 - M.above(m, s, K))));
    rule("NOTHING IS TOUCHED OUTSIDE THE FIELD", M.touch(m, 42, S) === null && M.touch(m, 0, S) === null && M.touch(m, 8, NaN) === null && M.touch(null, 8, S) === null);
  }

  {
    const m = model(world("flat"));
    rule("A PRICE AT OR BELOW ZERO IS CERTAIN TO BE PASSED", M.above(m, 4, 0) === 1 && M.above(m, 4, -3) === 1);
    rule("NO ANSWER OUTSIDE THE FIELD", [0, -1, 28, 1.5, NaN, null].every((s) => M.above(m, s, 100) === null && M.quantile(m, s, 0.5) === null) && M.above(m, 4, NaN) === null && M.quantile(m, 4, 0) === null && M.quantile(m, 4, 1) === null);
    rule("A CARD WITHOUT CURVES IS REFUSED BY NAME", M.oddsModel(null, SOUND).why === "engine" && M.oddsModel({}, SOUND).why === "engine" && M.oddsModel(world("flat"), {}).why === "gate");
    const c = world("flat");
    c.engine.spot = null;
    rule("A CARD WITHOUT A PRICE FOR ITS CURVES IS REFUSED BY NAME", model(c).why === "spot" && Object.keys(M.ODDS_WHY).includes("spot"));
    rule("EVERY REASON IS A SHORT SENTENCE", Object.values(M.ODDS_WHY).every((s) => s.split(/\s+/).length <= 14 && !/\b(will|should|expect|likely|forecast)\b/i.test(s)));
  }
  return bad;
}

const leaf = await loadMutated(LEAF);
const base = battery(leaf);
ok(base.length === 0, "the leaf passes its own battery: " + base.join("; "));

{
  const card = world("report"), m = leaf.oddsModel(card, SOUND), rows = 360, sessions = 45;
  const prices = Float64Array.from({ length: rows }, (_, i) => 280 + (240 * i) / rows), out = new Float64Array(rows);
  const field = () => { for (let s = 0; s < sessions; s++) leaf.column(m, 1 + (s % m.last), prices, out); };
  const r = compare(field);
  assertBudget(r, { median: 1.4, worst: 2.8 }, "a field of 45 sessions by 360 rows");
  checks++;
  console.log(`  a field of 45 sessions by 360 rows: ${r.subject.median.toFixed(2)} ms of CPU at the median, ${r.ratio.median.toFixed(2)} times the reference kernel`);
}

const served = readFileSync(new URL("../" + ODDS_BUNDLE_OUT, import.meta.url), "utf8");
ok(served === await buildQuantBundle(ODDS_BUNDLE_ENTRY, ODDS_GLOBAL), `${ODDS_BUNDLE_OUT} is what the generator builds from the leaf; run scripts/build-flows-quant-bundle.mjs, never edit it`);
{
  const box = vm.createContext({});
  vm.runInContext("var FlowsQuant = { kept: true };\n" + served, box);
  const B = box.FlowsQuant.odds, asked = [...new Set([...readFileSync(new URL("../" + PAGE, import.meta.url), "utf8").matchAll(/\bQ\.([a-zA-Z]+)\(/g)].map((m) => m[1]))];
  ok(box.FlowsQuant.kept === true && asked.length >= 8 && asked.every((k) => typeof B[k] === "function"), `the bundle joins FlowsQuant beside what is there and holds every function the page calls (${asked.join(", ")})`);
  const parts = [];
  for (const w of FIX.worlds) {
    const read = { smileGate, term: null, now: w.now }, a = leaf.oddsModel(w.card, read), b = B.oddsModel(w.card, read);
    if (JSON.stringify(a) !== JSON.stringify(b)) parts.push(w.name);
    for (const r of w.rows) for (const K of r.K) if (!Object.is(leaf.above(a, r.s, K), B.above(b, r.s, K))) parts.push(`${w.name} ${r.s} ${K}`);
  }
  ok(!parts.length, "the bundle answers every fixture question with the leaf's own bits: " + parts.slice(0, 3).join("; "));
}

const PLANTS = [
  ["a curve of its own left out", [["const p = e.smile.method === \"curve\" ? curveParams(e) : rawParams(e.smile);", "const p = rawParams(e.smile);"]]],
  ["a curve read as the slice under it", [["return sp ? { sp, c: 1 } : rawParams({ method: base, params });", "return rawParams({ method: base, params });"]]],
  ["a curve that cannot be read leaves nothing", [["return sp ? { sp, c: 1 } : rawParams({ method: base, params });", "return sp ? { sp, c: 1 } : null;"]]],
  ["a curve's bend forgotten in its light", [["for (let i = 0; i < 3; i++) BLEND[i] += m * AT[i];", "for (let i = 0; i < 2; i++) BLEND[i] += m * AT[i];"]]],
  ["a curve's near neighbour forgotten between two dates", [["[c.lo, c.lo ? 1 - c.L : 0]", "[c.lo, 0]"]]],
  ["a curve's spent variance kept", [["(p.sp ? { sp: p.sp, c: p.c * c } :", "(p.sp ? p :"]]],
  ["the curves left at the price they were read at", [["const move = Math.log(now.px) - base.lnF[s0]", "const move = 0"]]],
  ["the curves moved against the stock", [["const move = Math.log(now.px) - base.lnF[s0]", "const move = base.lnF[s0] - Math.log(now.px)"]]],
  ["the quoted strikes carried along with the price", [["[kq[0] + Math.max(0, -move), kq[1] + Math.min(0, -move)]", "kq"]]],
  ["the variance of traded sessions kept", [["const move = Math.log(now.px) - base.lnF[s0], j0 = base.seg[s0 + 1], spent = spentBy(base, s0, now.at);", "const move = Math.log(now.px) - base.lnF[s0], j0 = base.seg[s0 + 1], spent = 0;"]]],
  ["an open session charged whole", [["left = fin(at) ? sessionFractionLeft(at, base.dates[s0]) : 0;", "left = 0;"]]],
  ["the traded report's move left in", [["const jump = left < 1 && r && r.share && r.session === s0 ? r.share * whole : 0;", "const jump = 0;"], ["return before + jump + (1 - left) * (today - jump);", "return r && r.share && r.session === s0 ? before : before + (1 - left) * today;"]]],
  ["an expired card told that its curves failed", [["if (last < 1) return Object.freeze({ ...refuse(\"past\", base.left), today });", "if (last < 1) return refuse(\"none\", base.left);"]]],
  ["a price carried any distance", [["if (Math.abs(move) > ODDS.FAR * Math.sqrt(atm(base, Math.max(1, s0)))) return refuse(\"moved\", base.left);", ""]]],
  ["the forward of the last bar's day forgotten", [["lnF[t] = base.lnF[u] + move;", "lnF[t] = base.lnF[u] - base.lnF[0] + Math.log(now.px);"]]],
  ["the first stretch's clock begun again", [["L[t] = seg[t] ? base.L[u] : (atm(base, u) - spent) / whole;", "L[t] = base.L[u];"]]],
  ["the skew term dropped", [["return normCdf(z) - (normPdf(z) * d) / (2 * s);", "return normCdf(z);"]]],
  ["the skew term's sign flipped", [["return normCdf(z) - (normPdf(z) * d) / (2 * s);", "return normCdf(z) + (normPdf(z) * d) / (2 * s);"]]],
  ["d1 for d2", [["const s = Math.sqrt(w), z = -k / s - s / 2;\n  return normCdf(z)", "const s = Math.sqrt(w), z = -k / s + s / 2;\n  return normCdf(z)"]]],
  ["the skew term dropped from a column", [["u = normCdf(z) - (normPdf(z) * d) / (2 * s);", "u = normCdf(z);"]]],
  ["the skew term dropped from the quantiles", [["miss: 1 - p - normCdf(z) + (n * d) / (2 * s)", "miss: 1 - p - normCdf(z)"]]],
  ["the quantile of the other tail", [["miss: 1 - p - normCdf(z)", "miss: p - normCdf(z)"]]],
  ["the far curve's slope alone in a column", [["w += M * (ga + gb * (gr * y + q)); d += M * gb * (gr + y / q); }", "w += M * (ga + gb * (gr * y + q)); }"]]],
  ["calendar days for sessions", [["(i - after) / (n - 1)) * (1 - report.share) : i / n;", "(i - after) / (n - 1)) * (1 - report.share) : (calendarDays(asOf, dates[t]) - d0) / (hi.days - d0);"]]],
  ["weekends counted as sessions", [["if (isSession(d)) out.push(d);", "out.push(d);"]]],
  ["the spot for the forward", [["f0 + (gone / over) * total;", "lnF[0];"]]],
  ["the forward by sessions instead of days", [["f0 + (gone / over) * total;", "f0 + (i / n) * total;"]]],
  ["the step a session early", [["report.session <= hi.s ? report.session - s0 : 0;", "report.session <= hi.s ? report.session - s0 - 1 : 0;"]]],
  ["the step a session late", [["session = sessionOf(asOf, date) + (late ? 1 : 0)", "session = sessionOf(asOf, date) + 1"]]],
  ["the report's variance added on top of the rest", [["((i - after) / (n - 1)) * (1 - report.share)", "((i - after) / (n - 1))"]]],
  ["the move itself for its square", [["shareOf = (m) => (m * m) / whole;", "shareOf = (m) => m / whole;"]]],
  ["a withheld move drawn from another block", [["if (sd === null) {", "if (sd === null && !fin(ev.jq)) {"]]],
  ["another report's term block believed", [["if (term.earnings && dayOf(term.earnings.eventDay) !== date) return { ...base, code: \"unpublished\" };", ""]]],
  ["a move larger than its expiries allow drawn", [["return x > 0 && x < 1 ? (x * n > 1 ? null : \"small\") : \"exceeds\";", "return x * n > 1 ? null : \"small\";"]]],
  ["an unsound curve used", [["if (!verdict || verdict.sound !== true) {", "if (!verdict) {"]]],
  ["the gate's reason replaced", [["verdict && verdict.why); continue; }", "null); continue; }"]]],
  ["a two-state fit joined as a curve", [["if (e.smile.method === \"mixture\") {", "if (false) {"]]],
  ["a crossing stretch drawn", [["if (crosses(lo.p, hi.p, probes)) return \"cross\";", ""]]],
  ["a negative density between two curves drawn", [["for (let t = lo.s + 1; t < hi.s; t++) { const code = sliceFault(lo.p, hi.p, L[t], probes); if (code) return code; }", ""]]],
  ["a curve with a negative density accepted", [["if (!(leastVariance(p) > 0) || sliceFault(null, p, 1, probesOf(null, p)))", "if (!(leastVariance(p) > 0))"]]],
  ["a withheld stretch drawn all the same", [["if (session !== hi.s && model.held[j]) return null;", ""]]],
  ["extrapolation unmarked between expiries", [["const a = lo ? Math.max(lo.kq[0], hi.kq[0]) : hi.kq[0], b = lo ? Math.min(lo.kq[1], hi.kq[1]) : hi.kq[1];", "const a = lo ? Math.min(lo.kq[0], hi.kq[0]) : hi.kq[0], b = lo ? Math.max(lo.kq[1], hi.kq[1]) : hi.kq[1];"]]],
  ["a joined expiry's own two quotes taken as its range", [["if (!q.joined) return;", "return;"]]],
  ["a near choice of the reader's ignored", [["q.expiry === chosen && q.s <= model.last", "q.expiry === chosen && q.s <= model.last && q.s >= 15"]]],
  ["the light cut at a near choice", [["return Math.max(far.s, at ? Math.min(model.last, Math.round(at.s * (1 + ODDS.PAST))) : 0);", "return at ? at.s : far.s;"]]],
  ["the light run past the last curve", [["Math.min(model.last, Math.round(at.s * (1 + ODDS.PAST)))", "Math.round(at.s * (1 + ODDS.PAST))"]]],
  ["a curve quoted only near the money kept", [["knots: knots.filter(reaches)", "knots"], ["for (const q of knots) if (!reaches(q)) left.push(", "for (const q of []) left.push("]]],
  ["only the lower quotes asked to reach", [[" && survival(q.kq[1], varAt(q.p, q.kq[1]), slopeAt(q.p, q.kq[1])) <= ODDS.BODY", ""]]],
  ["a curve that misses its own quotes kept", [["if (missed(e.smile)) { out(\"misses\"); continue; }", ""]]],
  ["a miss judged whatever the level", [["m.rmseIvPts / (100 * m.atmIv) > ODDS.MISS", "m.rmseIvPts > 1.5"]]],
  ["the engine's own move drawn before the printed one", [["move = code === \"exceeds\" && fin(ev.jq) && ev.jq > 0 && why(ev.jq) === null ? ev.jq : sd;", "move = fin(ev.jq) && ev.jq > 0 ? ev.jq : sd;"]]],
  ["a step drawn before the report's block was read", [["if (!term || term.status !== \"ok\") return { ...base, code: \"unread\" };", "if (!term || term.status !== \"ok\") term = { eventMove: { sd: ev.jq } };"]]],
  ["a report usually after the close drawn on its own day", [["(late ? 1 : 0), last", "0, last"]]],
  ["three reports called a habit", [["return last.length === ODDS.HABIT && ", "return last.length >= 3 && "]]],
  ["the oldest reports called the habit", [["(a[0] < b[0] ? 1 : -1)).slice(0, ODDS.HABIT)", "(a[0] < b[0] ? -1 : 1)).slice(0, ODDS.HABIT)"]]],
  ["the dividend spread over its stretch", [["fall < 0 ? f0 + (hi.r * gone) / 365 + (t >= x ? fall : 0) : ", ""]]],
  ["the dividend a session late", [["(t >= x ? fall : 0)", "(t > x ? fall : 0)"]]],
  ["the dividend spread across its day's light", [["model.lnF[s - 1] + fall + f * (model.lnF[s] - model.lnF[s - 1] - fall)", "model.lnF[s - 1] + f * (model.lnF[s] - model.lnF[s - 1])"]]],
  ["the report spread across its day's light", [["L0 + leap + f * (model.L[s] - L0 - leap)", "L0 + f * (model.L[s] - L0)"]]],
  ["the light's curvature forgotten", [["(1 / w + 0.25) + e / 2)", "(1 / w + 0.25))"]]],
  ["a price past the quotes printed as odds", [["if (inside(model, session, v)) {", "if (v > 0) {"]]],
  ["a last quote and a line a hair apart both named", [["return out.filter((r) => r.last || !out.some((x) => x.last && Math.abs(x.p - r.p) < ODDS.CLOSE));", "return out;"]]],
  ["every line near a last quote dropped", [["CLOSE: 0.02", "CLOSE: 0.2"]]],
  ["the last quote given its line's chance", [["p: above(model, session, px), px, last: true", "p: line, px, last: true"]]],
  ["the last strike printed as its rounded distance", [["if (v > 0 && Math.abs(v - px) <= ODDS.ROUND * px) return v;", ""]]],
  ["the last strike disowned by the carry", [["K >= q[0] * (1 - ODDS.SLACK) && K <= q[1] * (1 + ODDS.SLACK)", "K >= q[0] && K <= q[1]"]]],
  ["quotes held to today's price without the move back", [["K * Math.exp(-model.read.move)", "K"]]],
  ["yesterday's quotes held to today's odds", [["model && model.ok && model.asOf === model.read.asOf && fin(K)", "model && model.ok && fin(K)"]]],
  ["withheld stretches lost after a carry", [["held: faults(m.knots, m.L) }", "held: readers.now ? m.knots.map(() => null) : faults(m.knots, m.L) }"]]],
  ["two outcomes in the words and one in the light", [["const s = Math.ceil(t), q = whole(model, s) && t > 0 ? twoAt(model, s) : null,", "const s = Math.ceil(t), q = null,"]]],
  ["two outcomes lit through the whole of their session", [["const own = c ? t - (s - 1) : 1;", "const own = 1;"]]],
  ["two outcomes read with d1", [["pairAbove = (q, k) => q.parts.reduce((a, c) => a + c.w * normCdf(-(k - c.x) / q.sd - q.sd / 2), 0)", "pairAbove = (q, k) => q.parts.reduce((a, c) => a + c.w * normCdf(-(k - c.x) / q.sd + q.sd / 2), 0)"]]],
  ["a joined expiry listed among the fitted", [["used: model.knots.filter((q) => !q.joined)", "used: model.knots.filter((q) => q.s > 0)"]]],
  ["what is left of today read with a whole session", [["c = w > 0 ? 1 - spent / w : 0;", "c = w > 0 ? 1 : 0;"]]],
  ["today read from the close before", [["lnF: q.lnF + move, share: c,", "lnF: q.lnF, share: c,"]]],
  ["the next expiry called today", [["w = q && q.s === s0 ? varAt(q.p, 0) : 0", "w = q ? varAt(q.p, 0) : 0"]]],
  ["touching taken for finishing", [["if (way !== null) return Math.min(1, Math.max(beyond, way));", "if (way !== null) return beyond;"]]],
  ["touching taken for twice finishing", [["if (way !== null) return Math.min(1, Math.max(beyond, way));", "if (way !== null) return Math.min(1, 2 * beyond);"]]],
  ["touching taken for the mean of two closed forms", [["if (way !== null) return Math.min(1, Math.max(beyond, way));", ""]]],
  ["touching walked on a curve that never bends", [["w2 = L * AT[2]", "w2 = 0"]]],
  ["today's rest of a curve read with the whole of it", [["share: c, p: scaledBy(q.p, c)", "share: c, p: q.p"]]],
  ["touching walked at the money's volatility alone", [["(more * dL) / Math.max(PATH.LEAST, gatheralG(k, w, w1, w2))", "main"]]],
  ["touching walked on the strike's own variance", [["(more * dL) / Math.max(PATH.LEAST, gatheralG(k, w, w1, w2))", "more * dL"]]],
  ["a report walked instead of leapt", [["from: from + leap, to: model.L[s], leap, fall,", "from, to: model.L[s], leap: 0, fall,"]]],
  ["a fall read as a rise", [["const up = K > S, over", "const up = true, over"]]],
  ["the farthest expiry for the horizon", [["Math.abs(q.s - ODDS.TARGET) < Math.abs(best.s - ODDS.TARGET)", "Math.abs(q.s - ODDS.TARGET) > Math.abs(best.s - ODDS.TARGET)"]]],
  ["a session count off the calendar accepted", [[" || (fin(e.sessions) && e.sessions !== s)", ""]]],
  ["a missing gate read as sound", [["if (typeof readers.smileGate !== \"function\") return refuse(\"gate\");", "if (typeof readers.smileGate !== \"function\") readers = { ...readers, smileGate: () => ({ state: \"sound\" }) };"]]],
];
for (const [name, transforms] of PLANTS) {
  const bad = [], build = await loadMutated(LEAF, transforms, { salt: ++planted });
  let crash = "";
  try { battery(build, bad); } catch (e) { crash = " (then: " + String(e.message).slice(0, 80) + ")"; }
  if (process.env.ODDS_SHOW) console.log(`  ${name}: ${bad.slice(0, 3).map((b) => b.slice(0, 90)).join(" | ")}${crash}`);
  ok(bad.length > 0, "a planted wrong build fails by a rule: " + name + crash);
}

const script = (rel, name, transforms = []) => {
  const ctx = vm.createContext({});
  vm.runInContext(applyTransforms(readFileSync(new URL("../" + rel, import.meta.url), "utf8"), transforms, rel), ctx);
  return ctx[name];
};
const monday = (iso) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

const PCT = bootUI().F.pct;
function pageBattery(P, C) {
  const bad = [];
  const rule = (name, pass) => { checks++; let good = false; try { good = pass(); } catch (e) { good = false; } if (!good) bad.push(name); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), W = P.words(PCT);
  const m = leaf.oddsModel(world("flat"), SOUND), all = m.dates;
  const byWeek = (from, end) => { const last = new Map(); all.forEach((d, s) => { if (s >= 1 && s <= end && monday(d) > from) last.set(monday(d), s); }); return [...last.values()]; };
  rule("ON DAILY BARS EVERY SESSION AFTER THE LAST BAR HAS ONE SLOT", () => same(P.slotsOf(all, 27, "2026-12-18", false), Array.from({ length: 27 }, (_, i) => i + 1)));
  rule("A BAR NEWER THAN THE CARD TAKES ITS SESSION'S SLOT", () => same(P.slotsOf(all, 27, "2026-12-22", false), Array.from({ length: 25 }, (_, i) => i + 3)));
  rule("ON WEEKLY BARS A SLOT IS THE LAST SESSION OF ITS WEEK, HOLIDAYS INCLUDED", () => same(P.slotsOf(all, 27, "2026-12-14", true), byWeek("2026-12-14", 27)) && P.slotsOf(all, 27, "2026-12-14", true)[0] === 4 && all[4] === "2026-12-24");
  rule("THE LAST WEEK ENDS ON THE HORIZON'S OWN SESSION", () => same(P.slotsOf(all, 25, "2026-12-14", true), byWeek("2026-12-14", 25)) && P.slotsOf(all, 25, "2026-12-14", true).at(-1) === 25);
  const mid = ["2026-12-16", "2026-12-17", "2026-12-18", ...all.slice(1)];
  rule("THE WEEK OF THE LAST BAR HAS NO FUTURE SLOT, WHATEVER DAY THE FEED DATES IT", () => ["2026-12-14", "2026-12-16", "2026-12-18"].every((d) => P.slotsOf(mid, 29, d, true)[0] === 6 && mid[6] === "2026-12-24"));
  rule("A WEEK WITH NO BAR YET HAS ONE", () => P.slotsOf(mid, 29, "2026-12-07", true)[0] === 2 && mid[2] === "2026-12-18");
  rule("A WEEKLY BAR NEWER THAN THE CARD TAKES ITS WEEK'S SLOT", () => same(P.slotsOf(all, 27, "2026-12-28", true), byWeek("2026-12-28", 27)));

  const days = P.slotsOf(all, 27, "2026-12-18", false), weeks = P.slotsOf(all, 27, "2026-12-14", true);
  rule("A REPORT SITS ON ITS OWN SESSION, OR IN ITS OWN WEEK", () => P.slotAt(days, all, 25, "2026-12-18", false) === 24 && P.slotAt(weeks, all, 25, "2026-12-14", true) === weeks.length - 1 && P.slotAt(weeks, all, 9, "2026-12-14", true) === 2);
  rule("A REPORT ALREADY TRADED OR PAST THE HORIZON IS NOT AHEAD", () => P.slotAt(P.slotsOf(all, 27, "2026-12-22", false), all, 2, "2026-12-22", false) === -1 && P.slotAt(P.slotsOf(all, 27, "2026-12-28", true), all, 6, "2026-12-28", true) === -1 && P.slotAt(P.slotsOf(all, 18, "2026-12-18", false), all, 22, "2026-12-18", false) === -1 && P.slotAt(days, all, 99, "2026-12-18", false) === -1 && P.slotAt(days, all, 0, "2026-12-18", false) === -1);

  rule("THE LAST PRICE IS THE LAST BAR'S, ON ITS OWN DAY", () => same(P.lastOf("2026-12-18", 130.6, null, ["2026-12-18", 1, 1, 1, 131]), { day: "2026-12-18", px: 130.6 }) && same(P.lastOf("2026-12-21", 143, null, ["2026-12-18", 1, 1, 1, 131]), { day: "2026-12-21", px: 143 }) && same(P.lastOf("2026-12-18", 130.6, null, null), { day: "2026-12-18", px: 130.6 }));
  rule("A WEEKLY BAR STANDS AT ITS WEEK'S LAST OPEN SESSION, WHATEVER DAY THE FEED DATES IT", () => ["2026-12-21", "2026-12-23", "2026-12-25"].every((d) => same(P.lastOf(d, 143, "2026-12-23", ["2026-12-22", 1, 1, 1, 142]), { day: "2026-12-23", px: 143 })));
  rule("BARS THAT LAG THE CARD GIVE WAY TO THE CARD'S OWN CLOSE", () => same(P.lastOf("2026-12-11", 126.8, "2026-12-18", ["2026-12-18", 1, 1, 1, 130.6]), { day: "2026-12-18", px: 130.6 }) && same(P.lastOf("2026-12-17", 138, null, ["2026-12-18", 1, 1, 1, 130.6]), { day: "2026-12-18", px: 130.6 }) && same(P.lastOf("2026-12-17", 138, null, ["2026-12-18", 1, 1, 1, null]), { day: "2026-12-17", px: 138 }));

  const share = (v) => (v.to - 251) / (v.to - v.from);
  rule("AT 1440 THE LIGHT TAKES A THIRD OF THE PLOT AND THE CANDLES KEEP AT LEAST FIVE WEEKS", () => [[27, 540], [27, 566], [22, 560], [18, 540], [13, 540]].every(([slots, w]) => { const v = C.aheadView(251, slots, w, false); return v.to === 251 + slots && share(v) >= 0.33 && 251 - v.from >= 26 && w / (v.to - v.from) <= 18 + 1e-9; }));
  rule("ON A WIDE SCREEN THE CANDLES KEEP THREE MONTHS AND THE LIGHT A QUARTER", () => { const v = C.aheadView(251, 27, 980, false); return 251 - v.from >= 62 && share(v) >= 0.26 && share(v) < 0.33; });
  rule("A NEAR DATE IS NEVER DRAWN AS A FEW FAT CANDLES", () => [3, 5, 8].every((slots) => { const v = C.aheadView(251, slots, 560, false); return 251 - v.from >= 26 && 560 / (v.to - v.from) <= 18; }));
  rule("A YOUNG NAME SHOWS EVERY BAR IT HAS", () => same(C.aheadView(12, 27, 560, false), { from: 0, to: 39 }));
  rule("A WEEKLY FIELD KEEPS FOURTEEN WEEKS OF CANDLES OR MORE", () => { const v = C.aheadView(251, 6, 560, true); return 251 - v.from >= 14 && 560 / (v.to - v.from) <= 24; });
  rule("WITH A FIELD ON, THE VIEW MAY NOT RUN PAST ITS LAST SESSION; WITHOUT ONE IT KEEPS ITS MARGIN", () => C.panView({ from: 200, to: 278 }, 278, 40, 0).to === 278 && C.panView({ from: 121, to: 254 }, 251, 40).to === 251 + C.GEO.RIGHT && C.zoomView({ from: 200, to: 278 }, 278, 50, 240, 0).to <= 278);

  rule("THE LIGHT'S CLOCK RUNS FROM THE LAST CLOSE THROUGH EVERY SESSION", () => P.timeAt(days, 0, 0) === 0 && days.every((x, j) => P.timeAt(days, j + 1, 0) === x) && Math.abs(P.timeAt(days, 4.5, 0) - 4.5) < 1e-12 && P.timeAt(days, 99, 0) === 27);
  rule("AND ON WEEKLY BARS THROUGH EACH WEEK'S OWN LAST SESSION", () => weeks.every((x, j) => P.timeAt(weeks, j + 1, 0) === x) && P.timeAt(weeks, 0.5, 0) === weeks[0] / 2 && [...Array(60)].every((_, i) => P.timeAt(weeks, (i + 1) / 10, 0) >= P.timeAt(weeks, i / 10, 0)));
  rule("LIGHT RISES WITH THE DENSITY, NEVER PAST WHOLE, AND NOTHING IS NO LIGHT", () => { for (let i = 1; i <= 200; i++) if (!(P.tone(i / 40) > P.tone((i - 1) / 40)) || !(P.tone(i / 40) < 1)) return false; return P.tone(0) === 0 && P.tone(NaN) === 0 && P.tone(-1) === 0; });
  rule("THE BEAM DIMS AS IT WIDENS, AND ITS CREST AT THE DATE READ IS HALF LIT", () => { const crest = (x) => { const ks = Float64Array.from({ length: 400 }, (_, i) => leaf.quantile(m, x, 0.02 + (0.96 * i) / 399)); return leaf.glow(m, x, ks, new Float64Array(400)).reduce((a, v) => Math.max(a, v), 0); }, far = crest(27), light = (x) => P.tone(crest(x) / far); return light(1) > light(5) && light(5) > light(14) && light(14) > light(27) && Math.abs(light(27) - 0.5) < 0.03 && light(1) > 0.9; });
  const ends = [{ s: 8, lo: -0.4, hi: 0.3 }, { s: 18, lo: -0.2, hi: 0.1 }, { s: 41, lo: -0.6, hi: 0.5 }];
  rule("BETWEEN TWO EXPIRIES THE QUOTED RANGE RUNS FROM ONE TO THE OTHER", () => same(P.quoteAt(ends, 18), [-0.2, 0.1]) && P.quoteAt(ends, 13).every((v, i) => Math.abs(v - [-0.3, 0.2][i]) < 1e-12) && same(P.quoteAt(ends, 2), [-0.4, 0.3]) && same(P.quoteAt(ends, 60), [-0.6, 0.5]) && P.quoteAt([], 5) === null);
  rule("THE LIGHT'S EDGE IS THE WIDEST THAT STAYS INSIDE THE QUOTES AND TURNS NO FASTER THAN ITS LIMIT", () => { let z = 7; const roll = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }; for (let k = 0; k < 300; k++) { let at = 0; const own = Array.from({ length: 1 + Math.floor(24 * roll()) }, () => ({ s: (at += 1 + Math.floor(3 * roll() * roll())), lo: -4 * roll(), hi: 4 * roll() })), turn = 0.02 + 0.5 * roll(), kept = JSON.stringify(own), out = P.hem(own, turn); if (JSON.stringify(own) !== kept || out.length !== own.length) return false; for (let i = 0; i < own.length; i++) { const hi = Math.min(...own.map((q) => q.hi + turn * Math.abs(q.s - own[i].s))), lo = Math.max(...own.map((q) => q.lo - turn * Math.abs(q.s - own[i].s))); if (Math.abs(out[i].hi - hi) > 1e-12 || Math.abs(out[i].lo - lo) > 1e-12 || out[i].s !== own[i].s) return false; } } return P.hem([], 1).length === 0; });
  rule("LIGHT IS WHOLE INSIDE THE QUOTES, FALLS SOFTLY PAST THEM AND NEVER TO NOTHING", () => { const q = [-0.2, 0.1], at = (k) => P.lit(k, q, 0.08); let before = at(0.1); if (at(-0.2) !== 1 || before !== 1 || at(0) !== 1) return false; for (let k = 0.101; k < 0.3; k += 0.001) { const v = at(k); if (!(v < before) && v > P.LOOK.FAINT + 1e-6) return false; if (before - v > 0.06) return false; before = v; } return Math.abs(at(0.3) - P.LOOK.FAINT) < 1e-3 && Math.abs(at(-0.4) - P.LOOK.FAINT) < 1e-3 && P.LOOK.FAINT > 0.1 && P.LOOK.FAINT < 0.5 && P.lit(0, null, 0.08) === 0; });
  rule("THE LIGHT IS WHOLE TO THE DATE READ AND GONE AT ITS END", () => P.fade(18, 18, 30) === 1 && P.fade(30, 18, 30) === 0 && P.fade(24, 18, 30) > 0 && P.fade(24, 18, 30) < 1 && P.fade(27, 27, 27) === 1 && P.fade(20, 5, 30) === 1);
  rule("A LINE IS DRAWN ONLY WHERE IT RUNS UNBROKEN TO THE DATE READ", () => P.runTo([1, 2, 3, 4], 3) === 0 && P.runTo([1, null, 3, 4], 3) === 2 && P.runTo([1, 2, 3, null], 3) === 4 && P.runTo([null, 2, 3, 4], 2) === 1);
  rule("THE QUOTES' RANGE IS SAID ONLY WHEN IT SAYS SOMETHING", () => P.rangeSaid({ lo: 27, hi: 41 }) === "quotes 27 to 41" && P.rangeSaid({ lo: 35, hi: 35 }) === "quotes 35" && P.rangeSaid({ lo: 0, hi: 100 }) === "" && P.rangeSaid(null) === "" && P.rangeSaid({ lo: 0, hi: 9 }) === "quotes 0 to 9");

  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  rule("LABELS NEVER TOUCH, KEEP THEIR ORDER AND STAY INSIDE", () => {
    for (let t = 0; t < 400; t++) {
      const n = 1 + Math.floor(rnd() * 11), ys = Array.from({ length: n }, () => 40 + rnd() * 160).sort((a, b) => a - b), at = P.place(ys, 14, 40, 200);
      if (at.length !== n || at[0] < 40 - 1e-9 || at[n - 1] > 200 + 1e-9) return false;
      for (let i = 1; i < n; i++) if (at[i] - at[i - 1] < 14 - 1e-9) return false;
    }
    return true;
  });
  rule("AND NO OTHER PLACING MOVES THEM LESS", () => {
    for (let t = 0; t < 120; t++) {
      const n = 2 + Math.floor(rnd() * 5), ys = Array.from({ length: n }, () => 40 + rnd() * 160).sort((a, b) => a - b), at = P.place(ys, 14, 40, 200), cost = (a) => a.reduce((c, y, i) => c + (y - ys[i]) ** 2, 0), best = cost(at);
      for (let k = 0; k < 60; k++) {
        const other = at.map((y) => y + (rnd() - 0.5) * 6).sort((a, b) => a - b);
        for (let i = 1; i < n; i++) other[i] = Math.max(other[i], other[i - 1] + 14);
        if (other[0] >= 40 && other[n - 1] <= 200 && cost(other) < best - 1e-6) return false;
      }
    }
    return true;
  });
  rule("LABELS WITH ROOM STAY WHERE THEY POINT", () => same(P.place([50, 80, 120], 14, 40, 200), [50, 80, 120]));
  rule("A TAP SETTLES ON A ROUND PRICE NO FINER THAN A PIXEL", () => P.nice(0.505) === 1 && P.nice(0.3) === 0.5 && P.nice(0.013) === 0.02 && P.nice(0.0001) === 0.01 && P.snap(149.87, 0.5, []) === 150 && P.snap(12.347, 0.013, []) === 12.34);
  rule("OR ON THE LEVEL IT IS OVER", () => P.snap(151.6, 0.5, [{ px: 150.25 }, { px: 128.4 }]) === 150.25 && P.snap(153, 0.5, [{ px: 150.25 }]) === 153);
  rule("THE ADDRESS HOLDS THE PIN", () => P.pinIn("#pin=150").v === 150 && P.pinIn("#pin=150.25").v === 150.25 && P.pinIn("#a=1&pin=12.5").v === 12.5 && P.pinIn("#pin=150").on === null);
  rule("AND THE DATE IT IS READ ON", () => { const back = P.pinIn(P.pinTo("#l=A:t=SYA101", 150.25, "2027-01-29")); return back.v === 150.25 && back.on === "2027-01-29" && P.pinTo("", 150, "2027-01-29") === "#pin=150@2027-01-29" && P.pinTo("#pin=150@2027-01-29&x=1", 160, "2027-02-19") === "#x=1&pin=160@2027-02-19" && P.pinTo("#pin=150@2027-01-29", null, null) === ""; });
  rule("AND ANYTHING ELSE IN IT IS NO PRICE", () => ["", "#pin=", "#pin=-5", "#pin=0", "#pin=1e9", "#pin=abc", "#pin=150<b>", "#pin=150@", "#pin=150@soon", "#pin=150@2027-1-9", "#ftGrid", "#spin=4", null].every((x) => P.pinIn(x).v === null && P.pinIn(x).on === null));
  rule("A PIN LEAVES THE REST OF THE ADDRESS ALONE", () => P.pinTo("#x=1", 150) === "#x=1&pin=150" && P.pinTo("#x=1&pin=150&y=2", 160.5) === "#x=1&y=2&pin=160.5" && P.pinTo("", 150) === "#pin=150" && P.pinTo("#pin=150", null) === "" && P.pinTo("#x&pin=150", null) === "#x" && P.pinTo("#pin=150&x", null) === "#x" && P.pinTo("#spin=4", null) === "#spin=4");
  rule("BESIDE A SHARED SELECTION IT IS ONE MORE OF THE SELECTION'S OWN PARTS, WHICH THAT PARSER PASSES OVER", () => P.pinTo("#l=A:t=NVDA;B:s=XLK", 150) === "#l=A:t=NVDA;B:s=XLK;pin=150" && P.pinIn("#l=A:t=NVDA;pin=150").v === 150 && P.pinTo("#l=A:t=NVDA;pin=150;B:s=XLK", 160.5) === "#l=A:t=NVDA;B:s=XLK;pin=160.5" && P.pinTo("#l=A:t=NVDA;pin=150", null) === "#l=A:t=NVDA");
  rule("ABOVE AND BELOW ADD TO A HUNDRED", () => { for (let i = 0; i <= 2000; i++) { const p = i / 2000, a = W.share(p), b = W.rest(p); if (/^\d+%$/.test(a) ? parseInt(a, 10) + parseInt(b, 10) !== 100 : !same([a, b].sort(), ["<1%", ">99%"])) return false; } return true; });
  rule("NEITHER IS EVER CERTAIN", () => W.share(0.997) === ">99%" && W.share(0.0004) === "<1%" && W.rest(0.0004) === ">99%" && W.share(0.99) === "99%" && W.share(0.01) === "1%");
  rule("A SHARE IS THE SITE'S OWN ROUNDING", () => { for (let i = 10; i <= 990; i++) if (W.share(i / 1000) !== PCT(i / 1000, 0)) return false; return W.share(0.305) === "31%" && W.rest(0.305) === "69%"; });
  const b = { unit: "day", n: 3, t: [1, 2, 3].map((d) => 1700000000 + d * 86400), o: [10, 11, 12], h: [12, 13, 14], l: [9, 10, 11], c: [11, 12, 13], v: [1, 1, 1], m: null }, L = C.layout(400, 300, 0, 26);
  const line = [{ key: "x", color: "--c", spec: { pane: "price", id: "sma" }, data: { lines: { value: [50, 50, 50] } } }];
  rule("THE CHART HANDS THE LAYER THE CANDLES' OWN RANGE AND DRAWS ON WHAT IT GETS BACK", () => { let got = null; const fr = C.frame(b, { from: 0, to: 6 }, L, line, C.ranks(b, false), [], null, (d) => { got = d; return [5, 20]; }); return got[0] > 8 && got[1] < 15 && fr.dom[0] === 5 && fr.dom[1] === 20; });
  rule("A PRICE SCALE THE READER DRAGGED STANDS", () => C.frame(b, { from: 0, to: 6 }, L, line, C.ranks(b, false), [], [1, 90], () => [5, 20]).dom[1] === 90);
  rule("WITH NO LAYER THE SCALE FITS THE LINES AS BEFORE", () => C.frame(b, { from: 0, to: 6 }, L, line, C.ranks(b, false), [], null).dom[1] > 50);
  const enc = (l) => l.join(","), dec = (x) => (x ? x.split(",") : []);
  rule("THE COOKIE KEEPS A PICTURE TURNED OFF OR ANOTHER ONE CHOSEN, AND NOTHING FOR THE FIRST", () => C.prefText("1d", false, ["sma:20"], enc) === "1d|0|sma:20" && C.prefText("1d", false, ["sma:20"], enc, null) === "1d|0|sma:20" && C.prefText("1w", true, [], enc, "0") === "1w|1||0" && C.prefText("1d", false, [], enc, "press") === "1d|0||press" && C.prefOf("1w|1||0", dec).pick === "0" && C.prefOf("1w|1||press", dec).pick === "press" && C.prefOf("1w|1|", dec).pick === null && C.prefOf("", dec).pick === null && C.prefOf("1d|0||<b>", dec).pick === null);
  return bad;
}
{
  const bad = pageBattery(script(PAGE, "__FlowsOddsTest"), script(CHART, "__FlowsBarsTest"));
  ok(bad.length === 0, "the page's half passes its own battery: " + bad.join("; "));
}
const WORN = [
  ["every session a slot on weekly bars", PAGE, [[" || (weekly && s < end && weekOf(dates[s + 1]) === weekOf(dates[s]))", ""]]],
  ["the last bar's own week drawn as the future", PAGE, [["weekOf(day) <= weekOf(lastBar)", "weekOf(day) < weekOf(lastBar)"]]],
  ["the field laid over a bar already traded", PAGE, [[": day <= lastBar);", ": false);"]]],
  ["a report already traded drawn ahead", PAGE, [["s >= dates.length || past(dates[s], lastBar, weekly) ? -1", "s >= dates.length ? -1"]]],
  ["a weekly bar taken for the day it is dated", PAGE, [["session && weekOf(session) === weekOf(bar) ? session : bar", "bar"]]],
  ["the price of bars that lag the card", PAGE, [["Array.isArray(own) && String(own[0]) > day && fin(own[4])", "false"]]],
  ["the light's clock one session late", PAGE, [["a = j ? slots[j - 1] : start;", "a = slots[j];"]]],
  ["weeks of equal length", PAGE, [["return a + (slots[j] - a) * clamp(u - j, 0, 1);", "return start + (slots[slots.length - 1] - start) * u / slots.length;"]]],
  ["light that does not fade with the density", PAGE, [["(v > 0 ? Math.pow(1 - Math.exp(-LOOK.GAIN * v), LOOK.HARD) : 0)", "(v > 0 ? 1 : 0)"]]],
  ["light past whole", PAGE, [["(v > 0 ? Math.pow(1 - Math.exp(-LOOK.GAIN * v), LOOK.HARD) : 0)", "(v > 0 ? LOOK.GAIN * v : 0)"]]],
  ["light too faint to be an object", PAGE, [["GAIN: 1,", "GAIN: 0.4,"]]],
  ["the quoted range of the next expiry at every date before it", PAGE, [["f = b.s > a.s ? (t - a.s) / (b.s - a.s) : 0;", "f = 1;"]]],
  ["an edge that only looks back", PAGE, [["for (let i = out.length - 2; i >= 0; i--) hold(out[i], out[i + 1]);", ""]]],
  ["an edge that looks one expiry each way", PAGE, [["hold = (q, by) => {", "hold = (q, z) => { const by = ends.find((x) => x.s === z.s);"]]],
  ["an edge wider than the quotes", PAGE, [["q.hi = Math.min(q.hi, by.hi + d)", "q.hi = Math.max(q.hi, by.hi - d)"]]],
  ["light cut dead at the last quote", PAGE, [["return LOOK.FAINT + (1 - LOOK.FAINT) * Math.exp(-off * off);", "return off > 0 ? 0 : 1;"]]],
  ["light past the last quote as bright as inside", PAGE, [["return LOOK.FAINT + (1 - LOOK.FAINT) * Math.exp(-off * off);", "return 1;"]]],
  ["a field that stops at a wall", PAGE, [["u <= from || end <= from ? 1 : Math.max(0, 1 - (u - from) / (end - from))", "1"]]],
  ["a line drawn in pieces", PAGE, [["while (from > 0 && line[from - 1] !== null) from--;", "from = 0;"]]],
  ["a range that says nothing printed", PAGE, [["(w.lo <= 0 && w.hi >= 100)", "false"]]],
  ["labels left on top of each other", PAGE, [["for (const [sum, k] of blocks) {", "return ys.slice();\n    for (const [sum, k] of blocks) {"]]],
  ["labels stacked from the top", PAGE, [["if (a[0] / a[1] <= b[0] / b[1]) break;", ""]]],
  ["a tap that ignores the level under it", PAGE, [["if (near) return near.px;", ""]]],
  ["a pin finer than a pixel", PAGE, [["const step = nice(per);", "const step = 0.0001;"]]],
  ["any text after pin= believed", PAGE, [["(?:@(\\d{4}-\\d{2}-\\d{2}))?$/", "(?:@(\\d{4}-\\d{2}-\\d{2}))?/"]]],
  ["a date that is lost from the address", PAGE, [['(on ? "@" + on : "")', '""']]],
  ["the address rewritten whole", PAGE, [['.replace(/(^|[&;])pin=[^&;]*/g, "").replace(/^[&;]/, "");', '.replace(/.*/g, "");']]],
  ["a pin that runs into the shared selection", PAGE, [['(/^l=/.test(rest) ? ";" : "&")', '"&"']]],
  ["above and below rounded apart", PAGE, [["pct(1 - parseInt(share(p), 10) / 100, 0)", "pct(1 - p, 0)"]]],
  ["a certainty printed", PAGE, [['p > 0.99 ? ">99%" : pct(p, 0)', "pct(p, 0)"]]],
  ["as many candles as sessions ahead", CHART, [["Math.round(by * slots)", "slots"], ["GEO.BACK, Math.ceil(width / (weekly ? GEO.WEEK : hours ? GEO.HOUR : GEO.SLOT)) - slots", "0"]]],
  ["the old opening of a hundred and thirty bars", CHART, [["const back = Math.max(Math.round(by * slots),", "const back = Math.max(GEO.OPEN, Math.round(by * slots),"]]],
  ["a few fat candles before a near date", CHART, [["weekly ? GEO.WEEKS : GEO.BACK, Math.ceil(width / (weekly ? GEO.WEEK : hours ? GEO.HOUR : GEO.SLOT)) - slots", "4"]]],
  ["the same view on a wide screen", CHART, [["width >= GEO.WIDE ? GEO.FAR : GEO.NEAR", "GEO.NEAR"]]],
  ["an empty margin after the field", CHART, [["const most = n + (pad === undefined ? GEO.RIGHT : pad);", "const most = n + GEO.RIGHT;"]]],
  ["the layer's range thrown away", CHART, [["fit ? fit(domain(b, i0, i1, [])) : domain(", "fit ? domain(b, i0, i1, []) : domain("]]],
  ["the lines' range handed to the layer", CHART, [["fit ? fit(domain(b, i0, i1, []))", "fit ? fit(domain(b, i0, i1, over.flatMap((it) => Object.values(it.data.lines))))"]]],
  ["the choice forgotten in the cookie", CHART, [[".concat(pick || [])", ""]]],
  ["any word in the cookie believed", CHART, [["/^(0|[a-z]{2,12})$/.test(parts[3] || \"\") ? parts[3] : null", "parts[3] || null"]]],
];
for (const [name, rel, transforms] of WORN) {
  const bad = pageBattery(script(PAGE, "__FlowsOddsTest", rel === PAGE ? transforms : []), script(CHART, "__FlowsBarsTest", rel === CHART ? transforms : []));
  if (process.env.ODDS_SHOW) console.log(`  ${name}: ${bad.slice(0, 3).join(" | ").slice(0, 200)}`);
  ok(bad.length > 0, "planted wrong build survived: " + name);
}

console.log(`✓ flows-odds: ${checks} assertions, ${PLANTS.length + WORN.length} planted wrong builds each failed`);
