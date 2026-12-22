import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { analogue, ANALOGUE, MEASURES } from "../shared/flows-quant-analogue.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { bootUI } from "./lib/ui-boot.mjs";
import { launch } from "./lib/browser.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = "/assets/js/flows-ticker-days.js";
const BUNDLE = "/assets/js/flows-quant-analogue.bundle.js";
const SHEET = "/assets/css/flows-ticker-days.css";
const TICKER = "/assets/js/flows-ticker.js";
const text = (p) => fs.readFileSync(path.join(ROOT, p.slice(1)), "utf8");
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const plain = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v));
const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
const once = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error("planted build did not apply: " + JSON.stringify(from.slice(0, 60)) + " matched " + n + " times"); return src.replace(from, () => to); };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOf = (d) => MONTHS[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);
const pct = (v, dp, plus) => formatFixed(v, { dp, shift: 2, suffix: "%", plus: !!plus });
const DASH = "\u2014", H = [1, 5, 10];

const EMIT = nightlyEmit();
const rd = (f) => JSON.parse(fs.readFileSync(path.join(EMIT, f), "utf8"));
const maybe = (f) => (fs.existsSync(path.join(EMIT, f)) ? rd(f) : { status: "absent" });
const nameOf = (t) => ({ t, card: rd(`-card-${t}.json`), hist: maybe(`-hist-${t}.json`) });

function rawOf({ card, hist }) {
  const rows = card.panels.context.candles, days = rows.map((k) => k[0]), closes = rows.map((k) => k[4]);
  const breaks = (card.panels.context.breaks || []).map((b) => b.date);
  if (!hist || !Array.isArray(hist.dd)) return { days, closes, breaks, hist: null };
  const day = (n) => { const d = new Date(Date.UTC(+hist.d0.slice(0, 4), +hist.d0.slice(5, 7) - 1, +hist.d0.slice(8, 10) + n)); return d.toISOString().slice(0, 10); };
  const wide = (s) => (s && s.x.length === hist.dd.length ? s.x.map((v) => (v === null ? null : s.s >= 0 ? v * Math.pow(10, s.s) : v / Math.pow(10, -s.s))) : null);
  return { days, closes, breaks, hist: { days: hist.dd.map(day), g: wide(hist.gex && hist.gex.g), np: wide(hist.volume && hist.volume.np), pc: wide(hist.volume && hist.volume.pc), oi: wide(hist.volume && hist.volume.oi) } };
}

const pool = fs.readdirSync(EMIT).map((f) => /^-card-(SYN\d{3}|[A-Z]{1,5})\.json$/.exec(f)).filter(Boolean).map((m) => m[1]).sort();
const NAMES = {};
for (const t of ["AAPL", ...pool]) {
  const x = nameOf(t);
  if (!((x.card.panels || {}).context || {}).candles) continue;
  const raw = rawOf(x), q = analogue(raw), kind = q.status === "ok" ? (q.finding ? "found" : x.hist.dd ? "quiet" : "fund") : q.status;
  if (!NAMES[kind]) NAMES[kind] = { ...x, raw, q };
  if (["quiet", "found", "none", "fund"].every((k) => NAMES[k])) break;
}
ok(["quiet", "found", "none", "fund"].every((k) => NAMES[k]), "THE DRY RUN HOLDS EACH STATE: " + Object.entries(NAMES).map(([k, v]) => k + " " + v.t).join(", "));
NAMES.thin = (() => { const x = plain({ card: NAMES.quiet.card, hist: NAMES.quiet.hist }); x.card.panels.context.candles = x.card.panels.context.candles.slice(-150); const raw = rawOf(x); return { t: NAMES.quiet.t, ...x, raw, q: analogue(raw) }; })();
ok(NAMES.thin.q.status === "thin" && NAMES.thin.q.eligible < 100, "a record of 150 sessions is too short to compare");

const least = (q) => Math.floor(Math.min(...q.worth) + 1e-9);
const count = (n, w) => n + " " + w + (n === 1 ? "" : "s");
function wantStory({ q }) {
  const now = dayOf(q.today ? q.today.day : "2026-01-01");
  if (q.status === "thin") return ["Too few sessions to compare.", `${q.eligible} of the 100 needed have ten sessions after them.`];
  if (q.status === "none") {
    const near = q.cases.slice().sort((a, b) => a.far - b.far)[0], z = q.today.scaled.map((v) => (v === null ? -1 : Math.abs(v))), worst = MEASURES[z.indexOf(Math.max(...z))];
    const what = { r1: "its last session", r5: "its last 5 sessions", r21: "its last 21 sessions", vol: "its volatility", high: "its distance from the high", gamma: "dealer gamma", premium: "net premium", putcall: "put to call volume", interest: "the change in open interest" }[worst];
    return [`No close match since ${dayOf(q.from)}.`, (near ? `The nearest, ${dayOf(near.day)}, is ${pct(near.far, 0)} of an ordinary distance away.` : "Every session is further off than an ordinary one.") + ` What sets ${now} apart: ${what}.`];
  }
  const found = `${count(q.cases.length, "session")} since ${dayOf(q.from)} looked like ${now}.`, worth = `They count as ${count(least(q), "separate case")}.`;
  if (!q.finding) return ["No different from any other day.", found + " " + worth];
  const j = H.indexOf(q.finding.horizon);
  return [`The ${j ? H[j] + " sessions" : "session"} after ran ${q.finding.up ? "stronger" : "weaker"} than usual.`, `${found} They did better than ${pct(q.beat[j], 0)} of ordinary sessions. ${worth} Chance alone does this ${pct(q.p, 1)} of the time.`];
}

function figuresOf({ raw, q }, i) {
  const { days, closes, hist } = raw, ch = (n) => closes[i] / closes[i - n] - 1;
  const r = Array.from({ length: 21 }, (_, k) => Math.log(closes[i - k] / closes[i - k - 1])), m = r.reduce((a, b) => a + b, 0) / 21, sd = Math.sqrt(r.reduce((a, v) => a + (v - m) ** 2, 0) / 20);
  const out = [pct(ch(1), 1, true), pct(ch(5), 1, true), pct(ch(21), 1, true), pct(closes[i] / Math.max(...closes.slice(i - 62, i + 1)) - 1, 1, true), pct(sd * Math.sqrt(252), 0)];
  if (!hist) return out;
  const at = (key, d) => { const k = hist.days.indexOf(d); return k < 0 || !hist[key] ? null : hist[key][k]; };
  const g = at("g", days[i]), past = days.slice(Math.max(0, i - 251), i + 1).map((d) => at("g", d)).filter((v) => v !== null);
  out.push(g === null || q.left.includes("gamma") ? null : pct((past.filter((v) => v < g).length + past.filter((v) => v <= g).length) / 2 / past.length, 0));
  out.push(null);
  out.push(at("pc", days[i]) === null ? null : formatFixed(at("pc", days[i]), { dp: 2 }));
  const a = at("oi", days[i]), b = at("oi", days[i - 1]);
  out.push(a === null || b === null ? null : pct(a / b - 1, 1, true));
  return out;
}

const F = bootUI().F;
const context = (extra = {}) => { const ctx = { Math, Number, Array, Object, String, Date, JSON, Map, Set, Promise, WeakMap, Float64Array, Int32Array, ...extra }; ctx.globalThis = ctx; vm.createContext(ctx); return ctx; };
const load = (src) => { const ctx = context(); vm.runInContext(src, ctx); return ctx.__DaysTest; };
const PURE = text(SCRIPT);

function copyBattery(D) {
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  for (const k of ["quiet", "fund"]) {
    const x = NAMES[k], got = plain(D.inputOf(x.card, x.hist));
    rule(`${k}: THE PAGE HANDS THE READER THE RECORD AS IT IS: days, closes, splits and each history series in its own units`, same(got.days, x.raw.days) && same(got.closes, x.raw.closes) && same(got.breaks, x.raw.breaks) && (x.raw.hist ? same(got.hist.days, x.raw.hist.days) && ["g", "np", "pc", "oi"].every((s) => got.hist[s].every((v, i) => (v === null) === (x.raw.hist[s][i] === null) && (v === null || Math.abs(v - x.raw.hist[s][i]) <= 1e-9 * Math.max(1, Math.abs(v))))) : got.hist === null));
  }
  rule("a history whose series is not its days' length is no series", (() => { const x = NAMES.quiet, h = plain(x.hist); h.gex.g.x.pop(); const got = plain(D.inputOf(x.card, h)); return got.hist.g === null && Array.isArray(got.hist.np); })());
  rule("a card with no candles and a row with no close hand over nothing to read", (() => { const x = plain(NAMES.quiet.card); x.panels.context.candles[3][4] = null; return plain(D.inputOf(x, null)).days.length === NAMES.quiet.raw.days.length - 1 && plain(D.inputOf({ panels: {} }, null)).days.length === 0; })());
  for (const k of ["quiet", "found", "none", "fund", "thin"]) {
    const s = D.story(NAMES[k].q, F), w = wantStory(NAMES[k]);
    rule(`${k}: the finding and its reason are said as they stand`, s.head === w[0] && s.lines.join(" ") === w[1]);
    rule(`${k}: no sentence runs past fourteen words`, [s.head, ...s.lines].join(" ").split(/(?<=[.!?]) /).every((t) => t.trim().split(/\s+/).length <= 14));
  }
  const up = { ...NAMES.found.q, finding: { horizon: 10, up: true }, beat: [0.5, 0.52, 0.64], p: 0.021 };
  rule("a stronger ten sessions is told as such", D.story(up, F).head === "The 10 sessions after ran stronger than usual." && D.story(up, F).lines[1] === "They did better than 64% of ordinary sessions." && / Chance alone does this 2\.1% of the time\.$/.test(D.story(up, F).lines[2]));
  rule("a record with a gap at its end is not compared", D.story({ status: "unread" }, F).head === "This session cannot be compared.");

  const x = NAMES.quiet, input = D.inputOf(x.card, x.hist), order = ["r1", "r5", "r21", "high", "vol", "gamma", "premium", "putcall", "interest"];
  for (const [name, c] of [["the last session", { ...x.q.today, typical: x.q.typical }], ["a case", x.q.cases[2]]]) {
    const i = x.raw.days.indexOf(c.day), want = figuresOf(x, i), got = order.map((id) => D.figure(id, c, input, F));
    rule(`WHAT WAS KNOWN on ${name} is worked from the closes and the history alone`, want.every((v, k) => (order[k] === "premium" ? got[k] === F.money(x.raw.hist.np[x.raw.hist.days.indexOf(c.day)], true) : got[k] === v)));
  }

  for (const [w, h] of [[960, 260], [340, 220], [1700, 460]]) {
    const L = D.layout(x.q, { width: w, height: h }), flat = [...L.cases, L.now, L.usual, L.middle, ...L.bands].flat();
    rule(`${w} wide: every path lies inside the plot, today on its middle line`, flat.every(([a, b]) => a >= L.x0 - 1e-6 && a <= L.x1 + 1e-6 && b >= L.y0 - 1e-6 && b <= L.y1 + 1e-6) && Math.abs(L.mid - (L.x0 + L.x1) / 2) < 1e-9 && Math.abs(L.x(10) - L.x1) < 1e-9 && Math.abs(L.x(-10) - L.x0) < 1e-9);
    const did = (i, n, typical) => Array.from({ length: n - -10 + 1 }, (_, k) => [L.x(k - 10), L.y(Math.log(x.raw.closes[i + k - 10] / x.raw.closes[i]) / typical)]), at = (got, want) => got.length === want.length && got.every((p, k) => Math.abs(p[0] - want[k][0]) < 1e-9 && Math.abs(p[1] - want[k][1]) < 1e-6);
    rule(`${w} wide: each path runs from ten sessions before to ten after, as the closes did`, x.q.cases.every((c, k) => at(L.cases[k], did(x.raw.days.indexOf(c.day), 10, c.typical))) && at(L.now, did(x.raw.days.length - 1, 0, x.q.typical)));
    const pair = (off) => { const E = D.layout({ ...x.q, middle: x.q.middle.map((_, k) => x.q.fan[2][21 + k] + off) }, { width: w, height: h }).ends; return Math.abs(E[0].at - E[1].at) >= 12.99 && (E[0].at < E[1].at) === (off > 0); };
    rule(`${w} wide: the two end labels never touch and keep their order`, L.ends.length === 2 && Math.abs(L.ends[0].at - L.ends[1].at) >= 12.99 && pair(0.02) && pair(-0.02));
    rule(`${w} wide: a lopsided year still has three steps on its scale`, Array.from({ length: 576 }, (_, i) => [-0.7 * (1 + (i % 24)), 0.6 * (1 + Math.floor(i / 24))]).every(([a, b]) => { const flat = x.q.fan.map((v) => v.map(() => 0)), one = { ...x.q.cases[0], path: x.q.cases[0].path.map((_, k) => (k === 25 ? a : k === 26 ? b : 0)) }, t = D.layout({ ...x.q, fan: flat, cases: [one], today: { ...x.q.today, path: x.q.today.path.map(() => 0) }, middle: null }, { width: w, height: h }).ticks; return t.length >= 3 && t.length <= 16 && t.includes(0); }));
    rule(`${w} wide: the steps are round, with zero among them`, L.ticks.length >= 3 && L.ticks.includes(0) && L.ticks.every((v, i, a) => !i || Math.abs(v - a[i - 1] - (a[1] - a[0])) < 1e-9));
    const T = D.timeline(x.q, input, w), xs = T.marks.map((m) => m.x);
    rule(`${w} wide: THE MARKS STAND ON THEIR OWN DATES, taller when nearer`, xs.every((v, i) => (!i || v > xs[i - 1]) && Math.abs(v - (T.x0 + ((x.q.cases[i].i - x.raw.days.indexOf(x.q.from)) / (x.raw.days.length - 1 - x.raw.days.indexOf(x.q.from))) * (T.x1 - T.x0))) < 1e-6) && T.marks.every((a, i) => T.marks.every((b, j) => (x.q.cases[i].weight > x.q.cases[j].weight ? a.h > b.h : true))) && Math.abs(T.today - T.x1) < 1e-9);
    rule(`${w} wide: the months are far enough apart to read`, T.months.every((m, i, a) => !i || m.x - a[i - 1].x >= 25.9));
  }
  rule("a measure's mark stays on its track", D.place(0) === 0.5 && D.place(4) === 1 && D.place(-9) === 0 && D.place(2) === 0.75);
  rule("what sets a session apart is its furthest measure", D.apart({ today: { scaled: [0.1, -0.4, null, 1.2, -3.1, null, null, null, 0.2] } })[0] === "high");
  return bad;
}

{
  const ctx = context();
  vm.runInContext(text(BUNDLE), ctx);
  for (const k of ["quiet", "found", "none", "fund"]) ok(same(ctx.FlowsQuant.analogue.analogue(NAMES[k].raw), NAMES[k].q), `THE BUNDLE IS THE LEAF: ${NAMES[k].t} reads the same to the last digit`);
  ok(same(analogue(NAMES.quiet.raw), NAMES.quiet.q) && NAMES.quiet.q.p === analogue(NAMES.quiet.raw).p, "and a second reading of one record gives the same chance");
}
eq(copyBattery(load(PURE)), [], "THE MODULE'S OWN ARITHMETIC: every rule holds");
for (const [name, from, to] of [
  ["a history read without its scale", "v * f : null", "v : null"],
  ["the days of a history off by one", "t0 + d * 864e5", "t0 + (d + 1) * 864e5"],
  ["opens taken for closes", "closes: rows.map((k) => k[4])", "closes: rows.map((k) => k[1])"],
  ["volatility left unannualised", "* c.typical * Math.sqrt(252)", "* c.typical"],
  ["a change of open interest against the same day", 'at("oi", input.days[i - 1])', 'at("oi", input.days[i])'],
  ["moves printed in typical days", "F.pct(Math.expm1(v * c.typical), 1, true)", "F.pct(v / 100, 1, true)"],
  ["the count given without what it is worth", 'const least = (q) => Math.floor(Math.min(...q.worth) + 1e-9);', "const least = (q) => q.cases.length;"],
  ["a finding told the wrong way round", 'q.finding.up ? "stronger" : "weaker"', 'q.finding.up ? "weaker" : "stronger"'],
  ["the best horizon confused with the first", "j = HORIZONS.indexOf(n)", "j = 0"],
  ["the furthest case called the nearest", "q.cases.reduce((a, c) => (a === null || c.far < a.far ? c : a), null)", "q.cases.reduce((a, c) => (a === null || c.far > a.far ? c : a), null)"],
  ["paths drawn from the first session of the month before", "path.slice(path.length - 1 - 2 * SPAN)", "path.slice(0, 2 * SPAN + 1)"],
  ["a scale with two steps on it", "while (Math.floor(hi / gap) - Math.ceil(lo / gap) < 2) gap = niceStep(gap * 0.45);", ""],
  ["end labels left where they fall", "if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 13) {", "if (false) {"],
  ["marks spaced by their order", "marks: q.cases.map((c) => ({ x: x(c.i)", "marks: q.cases.map((c, i) => ({ x: x0 + (i / q.cases.length) * (x1 - x0)"],
  ["marks shorter when nearer", "GEO.STEM + c.weight *", "GEO.STEM + (1 - c.weight) *"],
]) {
  let bad;
  try { bad = copyBattery(load(once(PURE, from, to))); } catch (e) { if (/planted build/.test(e.message)) throw e; bad = ["it threw: " + e.message]; }
  assert.ok(bad.length > 0 && !/^it threw/.test(bad[0]), `PLANTED, ${name}: ${bad[0] || "no rule caught it"}`);
  planted++;
}

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
const NOW = Date.parse("2026-08-24T22:00:00Z");
const PLAIN = String(FLOWS_PAGES.tickerPage({ username: "u" })), DESIGNED = FLOWS_PAGES.designShell(PLAIN, true);
const PLANTS = [
  ["the module read before it is opened", ["quiet"], { [TICKER]: (s) => once(s, 'UI.defer("days", { when: "visible", el: host, label: "The comparison" })', 'UI.defer("days")') }],
  ["the first case open at first, not the nearest", ["quiet"], { [SCRIPT]: (s) => once(s, "near = cases.reduce((a, c, i) => (a < 0 || c.far < cases[a].far ? i : a), -1)", "near = 0") }],
  ["today's path drawn past the centre", ["quiet"], { [SCRIPT]: (s) => once(s, "now: line(now, -SPAN)", "now: line(now, 0)") }],
  ["the bands swapped", ["quiet"], { [SCRIPT]: (s) => once(s, "bands: [[0, 4], [1, 3]]", "bands: [[1, 3], [0, 4]]") }],
  ["a case drawn under another's date", ["quiet"], { [SCRIPT]: (s) => once(s, 's("polyline", { class: "dy-hot", points: points(L.cases[i]) }, gHot);', 's("polyline", { class: "dy-hot", points: points(L.cases[(i + 1) % L.cases.length]) }, gHot);') }],
  ["the column of the open case not redrawn", ["quiet"], { [SCRIPT]: (s) => once(s, 'm.was.textContent = c ? figure(m.id, c, api.input, F) || DASH : "";', 'if (!m.was.textContent) m.was.textContent = c ? figure(m.id, c, api.input, F) || DASH : "";') }],
  ["the usual printed as the middle", ["quiet"], { [SCRIPT]: (s) => once(s, "percent(q.usual[j])", "percent(q.middle[n])") }],
  ["a table with its last case cut", ["quiet"], { [SCRIPT]: (s) => once(s, 'h("tbody", null, cases.map((c) => h("tr", null, h("th", { scope: "row" }, F.day(c.day))', 'h("tbody", null, cases.slice(1).map((c) => h("tr", null, h("th", { scope: "row" }, F.day(c.day))') }],
  ["arrow keys that run backwards", ["quiet"], { [SCRIPT]: (s) => once(s, 'e.key === "ArrowRight" || e.key === "ArrowUp" ? Math.min(last, at + 1)', 'e.key === "ArrowRight" || e.key === "ArrowUp" ? Math.max(0, at - 1)') }],
  ["Escape that closes the sheet under an open case", ["quiet"], { [SCRIPT]: (s) => once(s, 'if (S.sel !== null) line.setAttribute("data-esc", "first"); else line.removeAttribute("data-esc");', "") }],
  ["labels in the page's own size", ["quiet"], { [SHEET]: (s) => once(s, "font: 11px var(--font-text);", "") }],
  ["the picture left out of words", ["quiet"], { [SCRIPT]: (s) => once(s, 'desc.textContent = told.head + " " + told.lines.join(" ")', 'desc.textContent = "" + (told.lines.length ? "" : "")') }],
  ["a finding with no colour on its horizon", ["found"], { [SCRIPT]: (s) => once(s, 'off ? (q.beat[j] > 0.5 ? "up" : "down") : null', "null") }],
  ["every horizon coloured", ["found"], { [SCRIPT]: (s) => once(s, 'off ? (q.beat[j] > 0.5 ? "up" : "down") : null', 'q.beat[j] > 0.5 ? "up" : "down"') }],
  ["a middle drawn when nothing matched", ["none"], { [SCRIPT]: (s) => once(s, "middle: q.middle ? line(q.middle, 0) : null,", "middle: line(q.middle || fan[2], 0),") }],
  ["a fund listed with measures it does not have", ["fund"], { [SCRIPT]: (s) => once(s, "MEASURES.filter((m) => !(lack && q.left.includes(m[0])))", "MEASURES") }],
  ["a history still on its way read as none", ["late"], { [SCRIPT]: (s) => once(s, 'if (raw.hist && raw.hist.loading) { say("Reading this name\'s year of sessions."); return; }', "") }],
  ["a waiting module that says it is quiet", ["late"], { [TICKER]: (s) => once(s, 'ST("quiet", "The comparison loads when this module comes into view.", "Loading")', 'ST("quiet", "The comparison loads when this module comes into view.")') }],
  ["a row of dates too short for a thumb", ["phone"], { [SHEET]: (s) => once(s, "min-width: 0; height: 44px;", "min-width: 0; height: 30px;") }],
  ["labels that meet on a phone", ["phone"], { [SCRIPT]: (s) => once(s, "if (n > 1 || L.step > 32) s(", "if (true) s(") }],
  ["a drawing that keeps its first width", ["page"], { [SCRIPT]: (s) => once(s, "const w = Math.round(stage.clientWidth), ht", "const w = 640, ht") }],
  ["forced colours left to the page's own", ["forced"], { [SHEET]: (s) => once(s, "  .dy-mark.is-hot, .dy-middle { stroke: Highlight; }\n", "") }],
  ["a drawing without its sheet", ["lost"], { [SCRIPT]: (s) => once(s, 'if (!ok) { say("This module could not load its styles. Reload the page to try again."); return; }', "") }],
];
for (const [name, , mutate] of PLANTS) for (const [file, build] of Object.entries(mutate)) ok(build(text(file)) !== text(file), `PLANTED, ${name}: the build applies`);

const browser = await launch();

async function world(x, { html = PLAIN, mutate = {}, viewport = { width: 1440, height: 900 }, touch = false, hold = false, lost = null, hash = "" } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const W = { page, errors: [], asked: [], open: () => {} };
  const held = new Promise((done) => { W.open = done; }), gate = hold === true ? held : null, files = hold === "files" ? held : null;
  page.on("pageerror", (e) => W.errors.push(String(e)));
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    const json = (body) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (/ticker-days|quant-analogue/.test(u.pathname)) { W.asked.push(u.pathname); await files; }
      if (!fs.existsSync(f) || u.pathname === lost) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: mutate[u.pathname](fs.readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/now") return json({ serverNow: NOW, expected: x.card.sessionDate, phase: { phase: "closed", session: x.card.sessionDate, trading: false, lastClosed: x.card.sessionDate, endsAt: null }, keys: {}, quote: null });
    if (u.pathname === "/api/flows/hist") { await gate; return json(x.hist); }
    if (u.pathname.startsWith("/api/flows/")) { const key = u.pathname.slice("/api/flows/".length); return json(key === "card" ? x.card : { status: "pending" }); }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto("https://example.test/flows/ticker/?t=" + x.t + hash, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector('#ftDock [data-mod="m-days"]'));
  W.close = () => { W.open(); return ctx.close(); };
  return W;
}

const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const openDays = async (w) => { await w.page.click('#ftDock [data-mod="m-days"]'); await w.page.waitForFunction(() => { const m = document.getElementById("m-days"); return m && (m.querySelector(".dy") || m.querySelector(".dy-none")); }); await settle(w.page); };

const facts = (page) => page.evaluate(() => {
  const mod = document.getElementById("m-days"), dy = mod ? mod.querySelector(".dy") : null, flat = (n) => (n ? n.textContent.replace(/\s+/g, " ").trim() : null);
  const out = { module: !!mod, dy: !!dy, note: flat(mod && mod.querySelector(".dy-none")), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, sheets: document.querySelectorAll('link[href*="flows-ticker-days.css"]').length };
  if (!dy) return out;
  const q = (s) => [...dy.querySelectorAll(s)], pts = (n) => n.getAttribute("points").trim().split(/\s+/).map((p) => p.split(",").map(Number)), num = (n, a) => +n.getAttribute(a);
  const svg = dy.querySelector(".dy-svg"), strip = dy.querySelector(".dy-strip"), line = dy.querySelector(".dy-line"), body = document.querySelector(".ft-sheet-b");
  const boxes = (root) => [...root.querySelectorAll("text")].map((t) => { const b = t.getBBox(); return { text: t.textContent, x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height, w: b.width, size: getComputedStyle(t).fontSize }; });
  Object.assign(out, {
    head: flat(dy.querySelector(".dy-find")), sub: flat(dy.querySelector(".dy-sub")), state: dy.dataset.state, finding: dy.dataset.finding || null, sheet: body ? body.scrollHeight - body.clientHeight : null,
    note2: flat(dy.querySelector(".dy-note")), known: q(".dy-state tbody tr").map((r) => [...r.children].map((c) => c.textContent)), knownHead: q(".dy-state thead th").map(flat), marks: q(".dy-state .dy-now").map((n) => parseFloat(n.style.getPropertyValue("--p"))),
    beats: q(".dy-out tbody tr").map((r) => [...r.children].map((c) => c.textContent)), dots: q(".dy-out .dy-dot").map((n) => [parseFloat(n.style.getPropertyValue("--p")), n.dataset.tone || null]), chance: q(".dy-out .dy-chance").map((n) => [parseFloat(n.style.getPropertyValue("--p")), parseFloat(n.style.getPropertyValue("--q"))]),
    twin: q(".dy-table tbody tr").map((r) => [...r.children].map((c) => c.textContent)), keys: q(".dy-key").map(flat), read: flat(dy.querySelector(".dy-read")),
  });
  if (!svg) return out;
  const vb = svg.viewBox.baseVal, sb = strip.viewBox.baseVal, r = svg.getBoundingClientRect(), lr = line.getBoundingClientRect();
  return Object.assign(out, {
    w: vb.width, h: vb.height, drawn: [r.width, r.height], stage: dy.querySelector(".dy-stage").clientWidth, texts: boxes(svg), stripTexts: boxes(strip), stripW: sb.width,
    grid: q(".dy-g-back .dy-grid, .dy-g-back .dy-zero").map((n) => num(n, "y1")), mid: num(svg.querySelector(".dy-mid"), "x1"), steps: q(".dy-step").map((n) => num(n, "x1")),
    paths: q(".dy-path").map(pts), was: q(".dy-was").map(pts), glow: q(".dy-glow").length, now: q(".dy-today").map(pts), usual: q(".dy-usual").map(pts), middle: q(".dy-middle").map(pts), bands: q(".dy-band").map(pts), hot: q(".dy-hot").map(pts), dotsHot: q(".dy-hot-at").map((n) => [num(n, "cx"), num(n, "cy")]),
    bars: q(".dy-mark").map((n) => ({ x: num(n, "x1"), h: num(n, "y1") - num(n, "y2"), hot: n.classList.contains("is-hot") })), role: line.getAttribute("role"), aria: ["aria-label", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"].map((a) => line.getAttribute(a)), line: { x: lr.x, y: lr.y, w: lr.width, h: lr.height },
    said: (document.getElementById(svg.getAttribute("aria-describedby")) || {}).textContent || null, focus: document.activeElement === line, esc: line.getAttribute("data-esc"), moving: document.getAnimations().filter((a) => a.effect && dy.contains(a.effect.target)).length,
  });
});

const caseSaid = (c) => `${dayOf(c.day)}: ${pct(c.far, 0)} of an ordinary distance. The next 1, 5 and 10 sessions moved ${pct(c.change[0], 1, true)}, ${pct(c.change[1], 1, true)} and ${pct(c.change[2], 1, true)}.`;
const nearestOf = (q) => q.cases.reduce((a, c, i) => (a < 0 || c.far < q.cases[a].far ? i : a), -1);
const NAMESOF = ["1-session move", "5-session move", "21-session move", "From its high", "Volatility", "Dealer gamma rank", "Net premium", "Put to call", "Open interest change"];

function pictureRules(rule, f, x, where) {
  const { q, raw } = x, at = (k) => f.mid + k * ((f.steps[2] - f.mid) / 10);
  const ticks = f.texts.filter((t) => t.x < 34 && /^[+\u2212]?\d+(\.\d)?$/.test(t.text)).map((t) => +t.text.replace("\u2212", "-").replace("+", "")), slope = ticks.length > 1 ? (f.grid[ticks.length - 1] - f.grid[0]) / (ticks[ticks.length - 1] - ticks[0]) : NaN;
  if (process.env.DAYS_SHOW === "2") console.log("   ", JSON.stringify([where, ticks, f.grid, f.steps, f.mid, slope, f.w, f.stage, f.drawn]));
  const value = (y) => ticks[0] + (y - f.grid[0]) / slope, near = (a, b) => Math.abs(a - b) <= 0.16 / Math.abs(slope) + 1e-9;
  const alive = (path, from, want) => path.length === want.length && path.every(([a, b], i) => Math.abs(a - at(from + i)) < 0.11 && near(value(b), want[i]));
  rule(where + "the plot has its scale, and today stands at its centre", ticks.length === f.grid.length && ticks.length >= 3 && slope < 0 && Math.abs(f.steps[0] - at(1)) < 0.11 && Math.abs(f.steps[1] - at(5)) < 0.11 && f.w === f.stage && Math.abs(f.drawn[0] - f.w) < 1);
  const moved = (i, from, to, typical) => Array.from({ length: to - from + 1 }, (_, k) => Math.log(raw.closes[i + from + k] / raw.closes[i]) / typical);
  rule(where + "EACH PATH IS WHAT THE PRICE DID after its session, in that session's typical days", f.paths.length === q.cases.length && f.glow === q.cases.length && q.cases.every((c, k) => alive(f.paths[k], 0, moved(raw.days.indexOf(c.day), 0, 10, c.typical)) && alive(f.was[k], -10, moved(raw.days.indexOf(c.day), -10, 0, c.typical))));
  rule(where + "today's own path ends at the centre", f.now.length === 1 && alive(f.now[0], -10, moved(raw.days.length - 1, -10, 0, q.typical)));
  rule(where + "behind them stand every session's middle and the two bands", f.usual.length === 1 && alive(f.usual[0], 0, q.fan[2].slice(21)) && f.bands.length === 2 && f.bands.every((b, k) => b.length === 22 && alive(b.slice(0, 11), 0, q.fan[k].slice(21)) && alive(b.slice(11).reverse(), 0, q.fan[4 - k].slice(21))));
  rule(where + "their middle is drawn only when there is one", q.middle ? f.middle.length === 1 && alive(f.middle[0], 0, q.middle) : f.middle.length === 0);
  const clash = (list) => list.some((a, i) => list.some((b, j) => j > i && a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 2 && b.y < a.b - 2));
  rule(where + "no label touches another or leaves the drawing", !clash(f.texts) && !clash(f.stripTexts) && f.texts.every((t) => t.x >= -0.5 && t.r <= f.w + 0.5 && t.size === "11px") && f.stripTexts.every((t) => t.r <= f.stripW + 0.5));
  rule(where + "one mark for each case, the nearest lit", f.bars.length === q.cases.length && f.bars.every((b, i) => b.hot === (i === nearestOf(q))));
}

const WORLDS = {
  async quiet(mutate, rule) {
    const x = NAMES.quiet, { q } = x, w = await world(x, { mutate });
    try {
      await w.page.clock.runFor(2500);
      await settle(w.page);
      rule("nothing of the module is asked for before it is opened", w.asked.length === 0);
      await openDays(w);
      const f = await facts(w.page), n = nearestOf(q), c = q.cases[n], say = wantStory(x);
      if (!f.dy) { rule("the module is drawn", false); return w.errors; }
      rule("THE FINDING STANDS FIRST and is an honest one", f.head === say[0] && f.head === "No different from any other day." && f.sub === say[1] && f.finding === null);
      pictureRules(rule, f, x, "");
      rule("THE NEAREST CASE IS OPEN AT FIRST, and read out", f.read === caseSaid(c) && f.hot.length === 1 && f.hot[0].length === 21 && f.dotsHot.length === 3 && JSON.stringify(f.hot[0].slice(10)) === JSON.stringify(f.paths[n]) && f.keys[1] === dayOf(c.day) && f.keys[0] === dayOf(q.today.day));
      const now = figuresOf(x, x.raw.days.length - 1), then = figuresOf(x, x.raw.days.indexOf(c.day));
      rule("what was known at each close is listed for both sessions", JSON.stringify(f.known.map((r) => r[0])) === JSON.stringify(NAMESOF) && f.known.every((r, i) => (i === 6 ? /^[+\u2212]?<?\$/.test(r[2]) && /^[+\u2212]?<?\$/.test(r[3]) : r[2] === (now[i] || DASH) && r[3] === (then[i] || DASH))) && f.knownHead.slice(1).join() === dayOf(q.today.day) + "," + dayOf(c.day));
      rule("each horizon gives the share of ordinary sessions beaten, inside what chance does", f.beats.length === 3 && f.beats.every((r, j) => r[0] === String(H[j]) && r[1] === pct(q.beat[j], 0) && r[3] === pct(Math.exp(q.middle[H[j]] * q.typical) - 1, 1, true) && r[4] === pct(Math.exp(q.usual[j] * q.typical) - 1, 1, true)) && f.dots.every((d, j) => Math.abs(d[0] - q.beat[j]) < 1e-3 && d[1] === null) && f.chance.every((b, j) => Math.abs(b[0] - q.band[j][0]) < 1e-3 && Math.abs(b[1] - q.band[j][1]) < 1e-3));
      rule("A TABLE HOLDS THE SAME CASES", f.twin.length === q.cases.length && f.twin.every((r, i) => r[0] === dayOf(q.cases[i].day) && r[1] === pct(q.cases[i].far, 0) && H.every((_, j) => r[2 + j].startsWith(pct(q.cases[i].change[j], 1, true) + " \u00b7 "))));
      rule("the drawing is described in words", (f.said || "").startsWith(say[0] + " " + say[1]) && H.every((h, j) => f.said.includes("Over " + count(h, "session") + " they beat an ordinary one " + pct(q.beat[j], 0) + " of the time.")));
      rule("the row of dates is one control with a name, a place and a reading", f.role === "slider" && f.aria[0] === "Sessions like " + dayOf(q.today.day) && f.aria[1] === "1" && f.aria[2] === String(q.cases.length) && f.aria[3] === String(n + 1) && f.aria[4] === caseSaid(c) && f.line.h >= 44);
      rule("it stands still, asks for its sheet once and never runs sideways", f.moving === 0 && f.wide <= 0 && f.sheets === 1);

      const other = n > 3 ? 1 : q.cases.length - 2;
      await w.page.mouse.move(f.line.x + f.bars[other].x, f.line.y + 20);
      await settle(w.page);
      const h1 = await facts(w.page), there = figuresOf(x, x.raw.days.indexOf(q.cases[other].day));
      rule("POINTING AT A MARK opens that session, with what was known at its close", h1.known.every((r, i) => i === 6 || r[3] === (there[i] || DASH)) && h1.read === caseSaid(q.cases[other]) && h1.bars[other].hot && !h1.bars[n].hot && h1.knownHead[2] === dayOf(q.cases[other].day) && h1.keys[1] === dayOf(q.cases[other].day));
      await w.page.mouse.move(5, 5);
      await settle(w.page);
      rule("and leaving it goes back to the nearest", (await facts(w.page)).read === caseSaid(c));
      await w.page.focus("#m-days .dy-line");
      const press = async (key) => { await w.page.keyboard.press(key); await settle(w.page); return facts(w.page); };
      const right = await press("ArrowRight"), i1 = Math.min(q.cases.length - 1, n + 1);
      rule("the arrow keys walk the cases in the order of their dates", right.read === caseSaid(q.cases[i1]) && right.aria[3] === String(i1 + 1) && right.focus && (await press("ArrowLeft")).read === caseSaid(q.cases[i1 - 1]));
      rule("Home and End reach the first and the last", (await press("Home")).read === caseSaid(q.cases[0]) && (await press("End")).read === caseSaid(q.cases[q.cases.length - 1]));
      const esc = await press("Escape");
      rule("ESCAPE LETS GO OF THE SESSION FIRST, the sheet stays", esc.dy && esc.read === caseSaid(c) && esc.esc === null);
      await w.page.keyboard.press("Escape");
      await settle(w.page);
      rule("and the next Escape closes the sheet", await w.page.evaluate(() => { const s = document.getElementById("ftSheet"); return !s || s.hidden || !s.contains(document.getElementById("m-days")); }));
      return w.errors;
    } finally { await w.close(); }
  },
  async found(mutate, rule) {
    const x = NAMES.found, { q } = x, w = await world(x, { mutate, html: DESIGNED });
    try {
      await openDays(w);
      const f = await facts(w.page), say = wantStory(x), j = H.indexOf(q.finding.horizon);
      if (!f.dy) { rule("the module is drawn in the new design", false); return w.errors; }
      rule("A DIFFERENCE IS NAMED with what chance does", f.head === say[0] && f.sub === say[1] && f.finding === (q.finding.up ? "up" : "down") && / Chance alone does this \d+\.\d% of the time\.$/.test(f.sub));
      rule("and only the horizon beyond chance carries a colour", f.dots[j][1] === (q.beat[j] > 0.5 ? "up" : "down") && f.dots.every((d, k) => (d[1] !== null) === (q.beat[k] < q.band[k][0] || q.beat[k] > q.band[k][1])));
      pictureRules(rule, f, x, "in the new design: ");
      rule("in the new design the open module is seen whole, with nothing to scroll", f.sheet <= 1);
      return w.errors;
    } finally { await w.close(); }
  },
  async none(mutate, rule) {
    const x = NAMES.none, w = await world(x, { mutate });
    try {
      await openDays(w);
      const f = await facts(w.page), say = wantStory(x);
      if (!f.dy) { rule("a session with no match is drawn", false); return w.errors; }
      rule("WITH NO CLOSE MATCH the module says so and what sets the session apart", f.head === say[0] && f.sub === say[1] && f.beats.length === 0 && f.state === "none");
      pictureRules(rule, f, x, "with no match: ");
      return w.errors;
    } finally { await w.close(); }
  },
  async fund(mutate, rule) {
    const x = NAMES.fund, w = await world(x, { mutate });
    try {
      await openDays(w);
      const f = await facts(w.page), want = figuresOf(x, x.raw.days.length - 1);
      if (!f.dy) { rule("a name with no option history is drawn", false); return w.errors; }
      rule("WITH NO OPTION HISTORY five measures stand and the module says so", f.known.length === 5 && f.known.every((r, i) => r[2] === want[i]) && f.note2 === "Price measures only: this name has no option history on record." && f.head === wantStory(x)[0]);
      return w.errors;
    } finally { await w.close(); }
  },
  async thin(mutate, rule) {
    const x = NAMES.thin, w = await world(x, { mutate });
    try {
      await openDays(w);
      const f = await facts(w.page), say = wantStory(x);
      rule("A SHORT RECORD is not compared", f.dy && f.head === say[0] && f.sub === say[1] && f.paths === undefined);
      return w.errors;
    } finally { await w.close(); }
  },
  async late(mutate, rule) {
    const x = NAMES.quiet, y = await world(x, { mutate, hold: "files" });
    try {
      await y.page.click('#ftDock [data-mod="m-days"]');
      await y.page.waitForFunction(() => document.querySelector("#m-days .ui-silent"));
      rule("WHILE ITS FILES ARE ON THEIR WAY the module says it is loading, never that it is quiet", await y.page.evaluate(() => { const n = document.querySelector("#m-days .ui-silent"); return n.querySelector(".ui-silent-t").textContent === "Loading" && n.getAttribute("aria-label") === "Loading: Days like this"; }));
      y.open();
      rule("and it is drawn in the same place when they land", await y.page.waitForFunction(() => document.querySelector("#m-days .dy-svg .dy-path") && !document.querySelector("#m-days .ui-silent"), null, { timeout: 9000 }).then(() => true, () => false));
    } finally { await y.close(); }
    const w = await world(x, { mutate, hold: true });
    try {
      await openDays(w);
      const a = await facts(w.page);
      rule("WHILE THE HISTORY IS ON ITS WAY nothing is judged on prices alone", a.dy === false && a.note === "Reading this name's year of sessions.");
      w.open();
      await w.page.waitForFunction(() => document.querySelector("#m-days .dy-svg .dy-path"), null, { timeout: 9000 }).catch(() => {});
      await settle(w.page);
      const b = await facts(w.page);
      rule("and when it lands the open module is read once, whole", b.dy && b.known.length === 9 && b.head === wantStory(x)[0] && b.read === caseSaid(x.q.cases[nearestOf(x.q)]));
      return y.errors.concat(w.errors);
    } finally { await w.close(); }
  },
  async phone(mutate, rule) {
    const x = NAMES.quiet, { q } = x, w = await world(x, { mutate, viewport: { width: 390, height: 844 }, touch: true, html: DESIGNED });
    try {
      await openDays(w);
      const f = await facts(w.page);
      if (!f.dy) { rule("the module is drawn on a phone", false); return w.errors; }
      pictureRules(rule, f, x, "on a phone: ");
      rule("ON A PHONE nothing runs off the screen and the row of dates is a thumb tall", f.wide <= 0 && f.line.h >= 44 && f.w > 300 && f.h >= 200);
      const other = nearestOf(q) > 3 ? 0 : q.cases.length - 1;
      await w.page.evaluate(() => document.querySelector("#m-days .dy-line").scrollIntoView({ block: "center" }));
      await settle(w.page);
      const g = await facts(w.page);
      await w.page.touchscreen.tap(g.line.x + g.bars[other].x, g.line.y + 20);
      await settle(w.page);
      const t = await facts(w.page);
      rule("and a tap opens a session and keeps it open", t.read === caseSaid(q.cases[other]) && t.bars[other].hot);
      await w.page.tap("#m-days .dy-twin summary");
      await settle(w.page);
      rule("its table opens inside the screen", await w.page.evaluate(() => { const t = document.querySelector("#m-days .dy-twin-in"), r = t.getBoundingClientRect(); return r.width > 200 && r.right <= innerWidth + 0.5 && t.querySelector("tbody tr").getBoundingClientRect().height > 10; }) && (await facts(w.page)).wide <= 0);
      return w.errors;
    } finally { await w.close(); }
  },
  async page(mutate, rule) {
    const x = NAMES.quiet, w = await world(x, { mutate, viewport: { width: 2560, height: 1440 }, hash: "#ftGrid" });
    try {
      await w.page.waitForFunction(() => { const m = document.getElementById("m-days"); return m && m.closest("#ftGrid"); });
      await w.page.evaluate(() => document.getElementById("m-days").scrollIntoView({ block: "center" }));
      await w.page.waitForFunction(() => document.querySelector("#m-days .dy-svg .dy-path"));
      await settle(w.page);
      const f = await facts(w.page);
      pictureRules(rule, f, x, "in the one-page view: ");
      rule("IN THE ONE-PAGE VIEW it is drawn across the page", f.w > 1200 && f.wide <= 0);
      return w.errors;
    } finally { await w.close(); }
  },
  async forced(mutate, rule) {
    const w = await world(NAMES.quiet, { mutate });
    try {
      await openDays(w);
      await w.page.emulateMedia({ forcedColors: "active" });
      await settle(w.page);
      const c = await w.page.evaluate(() => {
        const probe = (v) => { const n = document.createElement("i"); n.style.color = v; document.body.append(n); const c = getComputedStyle(n).color; n.remove(); return c; }, at = (s, p) => [...new Set([...document.querySelectorAll("#m-days " + s)].map((n) => getComputedStyle(n)[p]))].join("|");
        return { ink: probe("CanvasText"), hi: probe("Highlight"), today: at(".dy-today", "stroke"), path: at(".dy-path", "stroke"), middle: at(".dy-middle", "stroke"), text: at(".dy-svg text", "fill"), glow: at(".dy-glow", "display"), lit: at(".dy-mark.is-hot", "stroke") };
      });
      rule("IN FORCED COLOURS every line takes the reader's ink, the middle and the open case their highlight", c.today === c.ink && c.path === c.ink && c.text === c.ink && c.middle === c.hi && c.lit === c.hi && c.glow === "none");
      return w.errors;
    } finally { await w.close(); }
  },
  async lost(mutate, rule) {
    const errors = [];
    for (const [lost, say] of [[SHEET, "This module could not load its styles. Reload the page to try again."]]) {
      const w = await world(NAMES.quiet, { mutate, lost });
      try { await openDays(w); const f = await facts(w.page); rule("a sheet that cannot be loaded leaves one sentence, never an unstyled drawing", f.dy === false && f.note === say); errors.push(...w.errors); } finally { await w.close(); }
    }
    const bare = plain({ card: NAMES.quiet.card, hist: NAMES.quiet.hist });
    bare.card.panels.context.candles = [];
    const w = await world({ t: NAMES.quiet.t, ...bare }, { mutate });
    try { const b = await w.page.evaluate(() => { const b = document.querySelector('#ftDock [data-mod="m-days"]'); return { off: b.getAttribute("aria-disabled"), why: b.title, mod: !!document.getElementById("m-days") }; }); rule("a card with no candles has no module, and its button says why", b.off === "true" && b.why === "Not on this card: no daily candles to compare." && !b.mod); errors.push(...w.errors); } finally { await w.close(); }
    return errors;
  },
};

async function battery(names, mutate = {}) {
  const bad = [];
  for (const name of names) {
    const rule = (what, pass) => { if (pass !== true) bad.push(what); };
    try { const errors = await WORLDS[name](mutate, rule); if (errors.length) bad.push("a page error in the " + name + " world: " + errors[0].slice(0, 160)); } catch (e) { bad.push("the " + name + " world could not finish: " + String(e && e.message ? e.message : e).split("\n")[0].slice(0, 160)); }
  }
  return bad;
}
const show = (line) => { if (process.env.DAYS_SHOW) console.log("  " + line); };
const only = process.env.DAYS_ONLY ? process.env.DAYS_ONLY.split(",") : null;

for (const name of Object.keys(WORLDS)) {
  if (only && !only.includes(name)) continue;
  const t0 = Date.now(), bad = await battery([name]);
  show(`${name} world ${Date.now() - t0} ms ${bad.join(" | ")}`);
  eq(bad, [], `DAYS LIKE THIS, the ${name} world: every rule holds on the served files`);
}

{
  ok(/<i hidden data-defer="days" data-src="\/assets\/js\/flows-quant-analogue\.bundle\.js\?v=\d+"><\/i>\s*<i hidden data-defer="days" data-src="\/assets\/js\/flows-ticker-days\.js\?v=\d+" data-css="\/assets\/css\/flows-ticker-days\.css\?v=\d+" id="ftDays"><\/i>/.test(PLAIN) && !/<script[^>]+(flows-ticker-days|quant-analogue)/.test(PLAIN), "THE PAGE declares the reader and then the module as one deferred group, and ships no script for them");
  const css = text(SHEET);
  ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css) && !/\/\*/.test(css) && !/@keyframes|animation|transition/.test(css), "THE SHEET holds no colour literal, no comment and no motion");
}

for (const [name, worlds, mutate] of PLANTS) {
  if (only) break;
  const bad = await battery(worlds, mutate);
  assert.ok(bad.length > 0, `PLANTED, ${name}: no rule caught it`);
  show(`planted ${name}: ${bad[0]}`);
  planted++;
}

await browser.close();
console.log(`✓ flows-days-render: ${checks} assertions, ${planted} planted wrong builds caught; ${Object.entries(NAMES).map(([k, v]) => `${k} ${v.t}`).join(", ")}; every path, band, mark and figure is worked again from the closes at 390, 1440 and 2560 px (${ANALOGUE.DRAWS} draws a name).`);
