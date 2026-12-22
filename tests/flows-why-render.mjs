import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import * as LEAF from "../shared/flows-attrib.js";
import { relationsOf } from "../shared/flows-relations.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { STRIP_FIELDS } from "../shared/flows-live.js";
import { nightlyEmit } from "./lib/nightly-emit.mjs";
import { bootUI } from "./lib/ui-boot.mjs";
import { launch } from "./lib/browser.mjs";
import { makeRng } from "./truth/rng.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = "/assets/js/flows-ticker-why.js";
const SHEET = "/assets/css/flows-ticker-why.css";
const TICKER = "/assets/js/flows-ticker.js";
const TICKER_CSS = "/assets/css/flows-ticker.css";
const text = (p) => fs.readFileSync(path.join(ROOT, p.slice(1)), "utf8");
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const plain = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v));
const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOf = (d) => MONTHS[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);
const pct = (v, dp, plus) => formatFixed(v, { dp, shift: 2, suffix: "%", plus: !!plus });
const unitsIn = (said) => { const m = /^([+\u2212]?)(<?)(\d+)\.(\d+)%$/.exec(said); return !m ? NaN : m[2] ? 0 : (m[1] === "\u2212" ? -1 : 1) * Number(m[3] + m[4]); };

const once = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error("planted build did not apply: " + JSON.stringify(from.slice(0, 60)) + " matched " + n + " times"); return src.replace(from, () => to); };

const F = bootUI().F;
const load = (src) => { const ctx = { Math, Number, Array, Object, String, Date, JSON, Map, Set, Promise }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.__WhyTest; };

function randomView(r) {
  const by = [null, "group", "industry", "sector", "funds"][Math.floor(r.uniform() * 5)], n = Math.floor(r.uniform() * 9), market = r.uniform() * 0.7, group = r.uniform() * (0.95 - market);
  const view = { beta: 1 + r.normal() * 0.6, by, label: by ? "Semiconductors" : null, loading: by ? 0.4 + r.uniform() : null, shared: by ? r.uniform() * 0.6 : null, share: { market, group: by ? group : 0, own: 1 - market - (by ? group : 0) },
    typical: r.uniform() < 0.9 ? 0.004 + r.uniform() * 0.02 : null, others: by ? Array.from({ length: n }, (_, i) => ["SYA" + (101 + i), 1 + r.normal() * 0.4, r.normal() * 0.02]) : [] };
  return r.uniform() < 0.1 ? { beta: view.beta } : view;
}

function copyBattery(T) {
  const bad = [];
  const rule = (name, pass) => { if (pass !== true) bad.push(name); };
  const r = makeRng("why-copy");
  let differ = 0, loose = 0, uneven = 0, wide = 0, shrink = 0;
  for (let i = 0; i < 3000; i++) {
    const view = randomView(r), moves = Object.fromEntries((view.others || []).filter(() => r.uniform() < 0.75).map((o) => [o[0], r.normal() * 0.03]));
    const args = { move: r.uniform() < 0.03 ? 0 : r.normal() * 0.04, market: r.normal() * 0.012, others: (t) => (Object.hasOwn(moves, t) ? moves[t] : null) };
    const a = T.splitMove(view, args), b = LEAF.splitMove(view, args);
    if (!same(a, b)) { differ++; continue; }
    if (Math.abs(a.parts.reduce((s, p) => s + p.v, 0) - args.move) > 1e-12) loose++;
    for (const dp of [1, 2]) {
      const cut = plain(T.footed(a.parts.map((p) => p.v), a.move, dp, F)), leaf = plain(LEAF.footed(a.parts.map((p) => p.v), a.move, dp)), scale = 10 ** (dp + 2);
      if (!same(cut, leaf) || cut.reduce((s, v) => s + unitsIn(pct(v, dp, true)), 0) !== unitsIn(pct(a.move, dp, true))) uneven++;
      if (a.parts.some((p, k) => Math.abs(cut[k] - p.v) * scale > 1 + 1e-6)) wide++;
    }
  }
  for (let i = 0; i < 400; i++) { const c = r.uniform(), K = 3 + Math.floor(r.uniform() * 20), k = 1 + Math.floor(r.uniform() * K); if (T.reliability(c, K, k) !== LEAF.reliability(c, K, k)) shrink++; }
  rule("THE PAGE'S SPLIT IS THE LEAF'S on 3,000 worlds, to the last digit", differ === 0 && shrink === 0);
  rule("its parts add up to the move", loose === 0);
  rule("THE PRINTED PARTS ADD TO THE PRINTED CHANGE, at one decimal and at two", uneven === 0);
  rule("and no part is printed a whole unit away from itself", wide === 0);
  rule("a few priced names never make a group", (() => { const s = T.splitMove({ beta: 1, by: "group", loading: 1, shared: 0.2, others: [["SYA101", 1], ["SYA102", 1], ["SYA103", 1]] }, { move: 0.02, market: 0.01, others: (t) => (t === "SYA103" ? null : 0.03) }); return s.missing === "few" && s.parts.map((p) => p.id).join() === "market,rest" && s.priced === 2 && s.of === 3; })());

  const S = (session, rows, readAt = session + "T18:00:00Z") => ({ session, fields: ["px", "prev", "chg"], rows, fresh: { readAt } });
  rule("a change is the price over its previous close", Math.abs(T.changeOf(S("2026-08-25", { SPY: [101, 100, 0.5] }), "SPY") - 0.01) < 1e-12);
  rule("with no previous close it is the row's own change, and an empty row is none", T.changeOf(S("2026-08-25", { SPY: [101, null, 0.02] }), "SPY") === 0.02 && T.changeOf(S("2026-08-25", { SPY: [null, null, null] }), "SPY") === null && T.changeOf(null, "SPY") === null && T.changeOf(S("2026-08-25", {}), "SPY") === null);

  const view = { day: "2026-08-24", market: { t: "SPY", last: Math.log(1.01) }, beta: 1.2, by: "group", label: "Semiconductors", loading: 0.8, shared: 0.3, share: { market: 0.4, group: 0.3, own: 0.3 }, typical: 0.01, last: Math.log(1.03), others: [["SYA101", 1, Math.log(1.02)], ["SYA102", 1, 0.01], ["SYA103", 1, 0.03]] };
  const read = { split: view, beta: 1.2, basis: { market: "SPY" } }, rows = { AAPL: [102, 100, null], SPY: [100.5, 100, null], SYA101: [99, 100, null] };
  const pick = (over) => T.choose({ ticker: "AAPL", read, cardDay: "2026-08-24", strips: null, point: { px: 206, prev: 200, live: false }, ...over });
  const night = pick({}), livePoint = { px: 210, prev: 200, live: true, readAt: "2026-08-25T18:05:00Z" };
  rule("AFTER THE CLOSE the night's own session is split, on the header's change", night.day === "2026-08-24" && night.live === false && night.named === false && Math.abs(night.move - 0.03) < 1e-12 && Math.abs(night.market - 0.01) < 1e-12 && Math.abs(night.others("SYA101") - 0.02) < 1e-12 && night.others("SYZ999") === null);
  rule("the night's closes stand on their own day even when live rows of that day are held", (() => { const p = pick({ strips: S("2026-08-24", rows) }); return p.live === false && Math.abs(p.market - 0.01) < 1e-12; })());
  rule("A LIVE HEADER is split from the live rows of the same session", (() => { const p = pick({ point: livePoint, strips: S("2026-08-25", rows) }); return p.live === true && p.day === "2026-08-25" && p.named === false && Math.abs(p.move - 0.05) < 1e-12 && Math.abs(p.market - 0.005) < 1e-12 && Math.abs(p.others("SYA101") + 0.01) < 1e-12; })());
  rule("a live header with no live rows shows the night's split and names its day", (() => { const p = pick({ point: livePoint }); return p.live === false && p.day === "2026-08-24" && p.named === true && Math.abs(p.move - 0.03) < 1e-12; })());
  rule("LIVE ROWS OLDER THAN TWENTY MINUTES are not mixed with a live price", (() => { const p = pick({ point: livePoint, strips: S("2026-08-25", rows, "2026-08-25T17:44:00Z") }), q = pick({ point: livePoint, strips: S("2026-08-25", rows, "2026-08-25T17:46:00Z") }); return p.live === false && p.named === true && q.live === true; })());
  rule("a card a session behind takes the live rows of the header's own day", (() => { const p = pick({ point: { px: 208, prev: 200, live: false, day: "2026-08-25" }, strips: S("2026-08-25", rows) }); return p.live === true && p.day === "2026-08-25" && p.named === false && Math.abs(p.move - 0.04) < 1e-12; })());
  rule("a header of a day neither read holds is split on the nearest read, named", (() => { const p = pick({ point: { px: 208, prev: 200, live: false, day: "2026-08-26" }, strips: S("2026-08-25", rows) }); return p.day === "2026-08-25" && p.named === true && Math.abs(p.move - 0.02) < 1e-12; })());
  rule("before the first night there is a beta to use, and with no beta nothing", (() => { const p = T.choose({ ticker: "AAPL", read: { split: null, beta: 1.2, basis: { market: "SPY" } }, cardDay: "2026-08-24", strips: S("2026-08-24", rows), point: { px: 206, prev: 200, live: false } }); return p !== null && p.view.by === undefined && Math.abs(p.move - 0.03) < 1e-12 && T.choose({ ticker: "AAPL", read: { split: null, beta: null }, point: livePoint, strips: S("2026-08-25", rows), cardDay: "2026-08-24" }) === null; })());

  const three = { move: 0.012, parts: [{ id: "market", v: 0.004 }, { id: "group", v: -0.011 }, { id: "own", v: 0.019 }] }, two = { move: 0.012, parts: [{ id: "market", v: 0.004 }, { id: "own", v: 0.008 }] };
  rule("THE LINE reads market, group and own in that order", T.wordings(three, "semiconductors", null, F)[0] === "Market +0.4%, semiconductors \u22121.1%, own +1.9%");
  rule("it has a shorter name and then none to fall back on", same(T.wordings(three, "semiconductors", null, F), ["Market +0.4%, semiconductors \u22121.1%, own +1.9%", "Market +0.4%, chips \u22121.1%, own +1.9%", "Market +0.4%, group \u22121.1%, own +1.9%"]));
  rule("a day that is not the header's stands first", T.wordings(two, null, "Aug 24", F)[0] === "Aug 24: market +0.4%, own +0.8%");
  rule("a name keeps its initials and loses its capitals", T.soft("REITs") === "REITs" && T.soft("Communication Services") === "communication services" && T.soft(null) === null);

  const w = T.waterfall(three.parts), want = [[7 / 19, 11 / 19], [0, 11 / 19], [0, 1]];
  rule("THE STEPS JOIN: each part starts where the one before it ended", w.steps.every((s, i) => Math.abs(s[0] - want[i][0]) < 1e-9 && Math.abs(s[1] - want[i][1]) < 1e-9) && Math.abs(w.zero - 7 / 19) < 1e-9 && Math.abs(w.total[0] - 7 / 19) < 1e-9 && Math.abs(w.total[1] - 1) < 1e-9);

  const said = (split, v) => T.told(split, v, "AAPL", F).join(" ");
  rule("EACH PART SAYS HOW IT IS MADE: the beta and the market, the loading and the others, the usual day", same(T.made({ parts: three.parts, beta: 1.2, market: 0.0113, loading: 0.8, mean: Math.log(0.9869), times: -2.34 }, "SPY", F), ["Beta 1.20, SPY +1.13%", "Loading 0.80, others beyond the market \u22121.31%", "2.3 times its usual day"]) && same(T.made({ parts: two.parts, beta: 1, market: -0.01, times: null }, "SPY", F), ["Beta 1.00, SPY \u22121.00%", null]));
  rule("what stands in for a group is named", said({ times: null, missing: null }, { by: "industry", label: "Semiconductors" }) === "It belongs to no group, so its line of business, semiconductors, stands in." && said({ times: null, missing: null }, { by: "sector", label: "Technology" }) === "It belongs to no group, so its sector, technology, stands in.");
  rule("a missing group part says why", said({ times: null, missing: "few", priced: 2, of: 6 }, view) === "Only 2 of its 6 group names are priced now." && said({ times: null, missing: "unfitted" }, { beta: 1 }) === "The group's part appears after the next nightly run." && said({ times: null, missing: null }, { by: null }) === "AAPL follows no group closely enough to split further.");
  return bad;
}

const PURE = text(SCRIPT);
eq(copyBattery(load(PURE)), [], "THE PAGE'S OWN COPY: every rule holds");
for (const [name, from, to] of [
  ["the group's mean taken over every listed name", "members.reduce((a, x) => a + x.after, 0) / k", "members.reduce((a, x) => a + x.after, 0) / K"],
  ["members left with their market part", "after: Math.log1p(v) - b * Math.log1p(market)", "after: Math.log1p(v)"],
  ["parts that add up only in logs", "print = Math.abs(r) > 1e-9 ? move / r : 1", "print = 1"],
  ["a loading that ignores how few are priced", "return k >= K || !(now > 0) ? 1 : (c + (1 - c) / K) / now;", "return 1;"],
  ["two names taken for a group", "k >= WHY.OTHERS", "k >= 2"],
  ["the typical day not widened when few are priced", "view.typical * Math.sqrt((1 - held * q) / (1 - held))", "view.typical"],
  ["each printed part rounded alone", "slice(0, Math.max(0, left)).forEach(([, i]) => { out[i]++; });", "slice(0, 0).forEach(([, i]) => { out[i]++; });"],
  ["the missing units given to the first parts", "sort((a, b) => b[0] - a[0] || a[1] - b[1])", "sort((a, b) => a[1] - b[1])"],
  ["a change read against the wrong close", "px / prev - 1 : fin(chg)", "prev / px - 1 : fin(chg)"],
  ["live rows taken over the night's own closes", "const pick = night && night.day === shown ? night : now &&", "const pick = now && now.day === shown ? now : night && night.day === shown ? night : now &&"],
  ["old rows mixed with a live price", "> WHY.SLACK_MS", "> Infinity"],
  ["another day's split shown as the header's", "named: pick.day !== shown", "named: false"],
  ["the night's log returns read as changes", "move: view.day === shown && fin(own) ? own : Math.expm1(view.last), market: Math.expm1(view.market.last)", "move: view.day === shown && fin(own) ? own : view.last, market: view.market.last"],
  ["the group's name dropped from the line", '(p.id === "group" ? group : NAMES[p.id])', '(p.id === "group" ? "group" : NAMES[p.id])'],
  ["every step drawn from zero", "const from = at; at += p.v; return [from, at];", "const from = at; at += p.v; return [0, p.v + 0 * from];"],
  ["a negative own part told with its sign", "F.px(Math.abs(split.times), 1)", "F.px(split.times, 1)"],
  ["the others' move told in logs", "Math.expm1(split.mean)", "split.mean"],
  ["the group's loading told as the market's beta", '"Beta " + F.px(split.beta, 2)', '"Beta " + F.px(split.loading, 2)'],
]) {
  const bad = copyBattery(load(once(PURE, from, to)));
  assert.ok(bad.length > 0, `PLANTED, ${name}: no rule caught it`);
  planted++;
}

const EMIT = nightlyEmit();
const rd = (f) => JSON.parse(fs.readFileSync(path.join(EMIT, f), "utf8"));
const T = "AAPL";
const CARD = rd(`-card-${T}.json`), CARD_X = rd(`-card-x-${T}.json`), HIST = rd(`-hist-${T}.json`), RELATIONS = rd("-relations.json");
const DAY0 = CARD.sessionDate, DAY = "2026-08-25", CLOSED = Date.parse("2026-08-24T22:00:00Z"), OPEN = easternInstant(DAY, 11 * 60);
const MOVE = CARD.panels.context.changePct;
const FIELDS = STRIP_FIELDS.map(([n]) => n);
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
ok(typeof MOVE === "number" && Math.abs(MOVE) > 0.001, `the dry run's ${T} moved ${pct(MOVE, 2, true)}`);

const VIEW = { day: DAY0, from: "2026-02-27", market: { t: "SPY", last: Math.log(1.0113) }, beta: 1.3, by: "group", label: "Semiconductors", sector: "Technology", loading: 0.9, shared: 0.4, share: { market: 0.42, group: 0.31, own: 0.27 },
  typical: 0.0104, last: Math.log1p(MOVE), others: [["SYA101", 1.1, Math.log(1.021)], ["SYA102", 0.9, Math.log(0.996)], ["SYA103", 1.4, Math.log(1.0183)], ["SYA104", 1.2, Math.log(0.9688)], ["SYA105", 1, Math.log(1.0072)]] };
const reading = (split, over = {}) => ({ ...relationsOf(RELATIONS, T), beta: 1.3, split, ...over });

function exact(view, move, market, changes) {
  const R = Math.log(1 + move), M = Math.log(1 + market), own = view.beta * M;
  const after = view.others.filter(([t]) => typeof changes(t) === "number").map(([t, b]) => Math.log(1 + changes(t)) - b * M);
  const group = view.by && after.length >= 3 ? (view.loading * after.reduce((a, b) => a + b, 0)) / after.length : null, k = move / R;
  return { market: own * k, group: group === null ? null : group * k, own: (R - own - (group || 0)) * k, raw: R - own - (group || 0) };
}
const NIGHT = exact(VIEW, MOVE, Math.exp(VIEW.market.last) - 1, (t) => Math.exp(VIEW.others.find((o) => o[0] === t)[2]) - 1);
const LIVE_ROWS = { SPY: [604.2, 600], SYA101: [51, 50], SYA102: [20.1, 20], SYA103: [98, 100], SYA104: [303, 300], SYA105: [10, 10] };
const liveChange = (t) => (LIVE_ROWS[t] ? LIVE_ROWS[t][0] / LIVE_ROWS[t][1] - 1 : null);
const stripsBody = (readAt) => ({ v: 1, key: "live:strips", session: DAY, status: "ok", fields: FIELDS, fresh: { readAt, vendorAt: readAt }, rows: Object.fromEntries(Object.entries(LIVE_ROWS).map(([t, [px, prev]]) => [t, FIELDS.map((f) => (f === "px" ? px : f === "prev" ? prev : f === "chg" ? px / prev - 1 : null))])) });

const PLAIN = String(FLOWS_PAGES.tickerPage({ username: "u" })), DESIGNED = FLOWS_PAGES.designShell(PLAIN, true);
const PLANTS = [
  ["parts printed unfooted", ["night"], { [SCRIPT]: (s) => once(s, "dp = 2, cut = footed(split.parts.map((p) => p.v), split.move, dp, F)", "dp = 2, cut = split.parts.map((p) => p.v * 1.02)") }],
  ["every bar drawn upward", ["night"], { [SCRIPT]: (s) => once(s, "y: p.v >= 0 ? mid - len : mid,", "y: mid - len,") }],
  ["bars sized by their order", ["night"], { [SCRIPT]: (s) => once(s, "const len = Math.max(1, (Math.abs(p.v) / full) * (mid - 1));", "const len = 9 - 2 * i;") }],
  ["a slot that opens a row of its own on a desk", ["night"], { [TICKER_CSS]: (s) => once(s, '.ft-glance[data-glance="on"] .ft-why { flex: 1 1 200px; }', '.ft-glance[data-glance="on"] .ft-why { flex: 1 1 100%; min-height: 24px; }') }],
  ["type larger than the row's", ["night"], { [SHEET]: (s) => once(s, ".ft-why .wy-line { font: var(--t-caption); font-variant-numeric: tabular-nums; }", "") }],
  ["steps drawn from the left edge", ["night"], { [SHEET]: (s) => once(s, "left: calc(var(--a) * 100%)", "left: 0") }],
  ["the names in the order they were read", ["night"], { [SCRIPT]: (s) => once(s, "sort((a, b) => Math.abs(b.move) - Math.abs(a.move) || (a.t < b.t ? -1 : 1))", "sort((a, b) => (a.t < b.t ? -1 : 1))") }],
  ["a member's move shown after its market part", ["night"], { [SCRIPT]: (s) => once(s, "F.pct(m.move, 1, true)", "F.pct(m.after, 1, true)") }],
  ["shares that leave the group out", ["night"], { [SCRIPT]: (s) => once(s, '.filter((x) => x[0] !== "group" || view.by)', '.filter((x) => x[0] !== "group")') }],
  ["a line with no spoken day", ["night"], { [SCRIPT]: (s) => once(s, '" on " + F.day(got.day) + ". " + words[0]', '". " + words[0]') }],
  ["a line that opens the card before last", ["night"], { [SCRIPT]: (s) => once(s, "const st = slot.__why.state;", "const st = api.state;") }],
  ["a line that never shortens", ["tablet"], { [SCRIPT]: (s) => once(s, "if (b.scrollWidth <= slot.clientWidth + 0.5) break;", "break;") }],
  ["the line left in the first row on a wide screen", ["wide"], { [TICKER_CSS]: (s) => once(s, "@container fthero (min-width: 1000px) {", "@container fthero (min-width: 9000px) {") }],
  ["a phone's line too short to press", ["phone"], { [SHEET]: (s) => once(s, ".ft-why .wy-line { min-height: 44px; margin: 0; padding: 0; font: var(--t-footnote); font-variant-numeric: tabular-nums; }", "") .replace("(pointer: coarse) { .wy-line, ", "(pointer: coarse) { ") }],
  ["a group guessed from two names", ["states"], { [SCRIPT]: (s) => once(s, "k >= WHY.OTHERS", "k >= 1") }],
  ["a failed read that cannot be asked again", ["states"], { [SCRIPT]: (s) => once(s, "onclick: () => { asked = 0; load(); }", "onclick: () => {}") }],
  ["the market fund split against itself", ["states"], { [TICKER]: (s) => once(s, 'el.hidden = card.ticker === "SPY";', "el.hidden = false;"), [SCRIPT]: (s) => once(s, 'if (body && body.status === "market") { slot.hidden = true; return; }', "") }],
  ["a line drawn without its sheet", ["lost"], { [SCRIPT]: (s) => once(s, "if (api.dead || !ok) return;", "if (api.dead) return;") }],
  ["a line that never follows the price", ["live"], { [TICKER]: (s) => once(s, "    if (SPLIT.api) SPLIT.api.update();\n", "") }],
  ["a line rebuilt on every tick", ["live"], { [SCRIPT]: (s) => once(s, 'if (!b || b.tagName !== "BUTTON" || b.classList.contains("is-quiet")) {', "if (true) {") }],
  ["the live rows asked for on every tick", ["live"], { [SCRIPT]: (s) => once(once(s, "if (waiting || Date.now() - asked < WHY.AGAIN_MS) return;", "if (waiting) return;"), "if (wantLive && (!body || (point.live && got && !got.live))) ask();", "if (wantLive) ask();") }],
  ["bars lost in forced colours", ["forced"], { [SHEET]: (s) => once(s, "  .wy-bar[data-tone] { fill: CanvasText; }\n", "") }],
];
for (const [name, , mutate] of PLANTS) for (const [file, build] of Object.entries(mutate)) ok(build(text(file)) !== text(file), `PLANTED, ${name}: the build applies`);

const browser = await launch();

async function world({ html = PLAIN, mutate = {}, viewport = { width: 1440, height: 900 }, touch = false, read = reading(VIEW), gated = false, live = null, fail = 0, ticker = T, sheet = "ok" } = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const W = { page, errors: [], relations: 0, strips: 0, fail, live, open: () => {} };
  const gate = gated ? new Promise((done) => { W.open = done; }) : Promise.resolve();
  page.on("pageerror", (e) => W.errors.push(String(e)));
  const iso = (ms) => new Date(ms).toISOString(), at = () => (live ? live.now : CLOSED);
  const card = ticker === T ? CARD : JSON.parse(JSON.stringify(CARD).replaceAll('"' + T + '"', '"' + ticker + '"'));
  const phase = live ? { phase: "rth", session: DAY, trading: true, lastClosed: DAY0, endsAt: iso(easternInstant(DAY, 16 * 60)) } : { phase: "closed", session: DAY0, trading: false, lastClosed: DAY0, endsAt: null };
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "X-Server-Now": String(at()) }, body: JSON.stringify(body) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f) || (sheet !== "ok" && u.pathname === SHEET)) return route.fulfill({ status: 404, body: "" });
      if (mutate[u.pathname]) return route.fulfill({ contentType: MIME[path.extname(f)], body: mutate[u.pathname](fs.readFileSync(f, "utf8")) });
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname === "/api/flows/relations") { W.relations++; await gate; if (W.fail > 0) { W.fail--; return json({ error: { code: "x" } }, 500); } return json(read); }
    if (u.pathname === "/api/flows/lk") { if (u.searchParams.get("k") === "strips") { W.strips++; return json(live && live.strips ? stripsBody(live.strips) : { status: "pending" }); } return json({ status: "pending" }); }
    if (u.pathname === "/api/flows/now") return json({ serverNow: at(), expected: DAY0, phase, keys: {}, quote: live ? { status: "ok", ticker, price: live.px, prevClose: live.prev, open: live.prev, high: live.px, low: live.prev, readAt: iso(live.now - 2000), tapeTime: iso(live.now - 3000) } : null });
    if (u.pathname.startsWith("/api/flows/")) { const key = u.pathname.slice("/api/flows/".length); return json({ card, "card-x": CARD_X, hist: HIST }[key] || { status: "pending" }); }
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  await page.clock.install({ time: new Date(at()) });
  await page.goto("https://example.test/flows/ticker/?t=" + ticker, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("#ftDock .ft-dock-b") && document.querySelector("#ftPx .ui-capsule"));
  W.close = () => { W.open(); return ctx.close(); };
  return W;
}

const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const seen = (page) => page.waitForFunction(() => { const b = document.querySelector("#ftWhy > *"); return b && b.textContent; });
const facts = (page) => page.evaluate(() => {
  const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const slot = document.getElementById("ftWhy"), line = slot.firstElementChild, t = line && line.querySelector(".wy-t");
  const rgba = (v) => { const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); c.fillStyle = "#000"; c.fillRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = (c) => c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const cap = document.querySelector("#ftPx .ui-capsule"), ground = rgba(getComputedStyle(document.body).backgroundColor), ink = t ? rgba(getComputedStyle(t).color) : null;
  return {
    hidden: slot.hidden, slot: box(slot), line: box(line), tag: line ? line.tagName : null, said: t ? t.textContent : line ? line.textContent : null, label: line ? line.getAttribute("aria-label") : null, expanded: line ? line.getAttribute("aria-expanded") : null,
    bars: line ? [...line.querySelectorAll(".wy-bar")].map((n) => ({ y: +n.getAttribute("y"), h: +n.getAttribute("height"), tone: n.dataset.tone, fill: getComputedStyle(n).fill })) : [], zero: line && line.querySelector(".wy-zero") ? +line.querySelector(".wy-zero").getAttribute("y1") : null,
    change: cap ? (/[+\u2212]?\d+\.\d+%/.exec(cap.textContent) || [null])[0] : null, main: box(document.getElementById("ftGMain")), chips: box(document.querySelector("#ftChips .ui-chips")), last: box(document.getElementById("ftLast")), font: t ? getComputedStyle(t).fontSize : null,
    contrast: ink ? (lum(ink) + 0.05) / (lum(ground) + 0.05) : null, scroll: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, focus: document.activeElement === line, links: document.querySelectorAll('link[href*="flows-ticker-why.css"]').length,
  };
});
const popover = (page) => page.evaluate(() => {
  const p = document.getElementById("fxPop");
  if (!p || !p.matches(":popover-open")) return null;
  const q = (s) => [...p.querySelectorAll(s)], flat = (n) => n.textContent.replace(/\s+/g, " ").trim(), r = p.getBoundingClientRect();
  return {
    title: p.querySelector("h3").textContent, day: q(".ui-pill").map(flat).join(), modal: p.getAttribute("role"),
    rows: q(".wy-row").map((n) => { const t = n.querySelector(".wy-track").getBoundingClientRect(), i = n.querySelector(".wy-track i"), b = i.getBoundingClientRect(); return { name: n.querySelector("dt").textContent, note: n.querySelector(".wy-how") ? flat(n.querySelector(".wy-how")) : null, said: n.querySelector("dd b").textContent, tone: i.dataset.tone, a: (b.left - t.left) / t.width, b: (b.right - t.left) / t.width, total: n.classList.contains("is-total") }; }),
    says: p.querySelector(".wy-pop > p:not([class])") ? flat(p.querySelector(".wy-pop > p:not([class])")) : null, heads: q("h4").map(flat), keys: q(".wy-keys li").map(flat), shares: q(".wy-share i").map((n) => n.getBoundingClientRect().width),
    names: q(".wy-names a").map((a) => [a.querySelector("span").textContent, a.querySelector("b").textContent, a.getAttribute("href"), a.querySelector("b").dataset.tone, a.getBoundingClientRect().height]), more: q(".wy-more").map(flat), go: q(".wy-go a").map((a) => [flat(a), a.getAttribute("href")]),
    inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, sideways: p.scrollWidth - p.clientWidth, html: p.querySelectorAll("img, script").length,
  };
});
const partsIn = (said) => [...String(said).matchAll(/[+\u2212]?\d+\.\d%/g)].map((m) => unitsIn(m[0]));
const nearUnits = (got, want) => got.length === want.length && got.every((u, i) => Math.abs(u - want[i] * 1000) <= 1 + 1e-6);
const wants = (e) => [e.market, ...(e.group === null ? [] : [e.group]), e.own];

function lineRules(rule, f, e, words, where) {
  if (process.env.WHY_SHOW === "2") console.log("   ", where || "night", JSON.stringify([f.said, f.slot, f.line, f.font]));
  const got = partsIn(f.said), top = Math.max(...wants(e).map(Math.abs), 0.01);
  rule(where + "the line reads its parts in words", f.tag === "BUTTON" && words.test(f.said || ""));
  rule(where + "THE PRINTED PARTS ARE THE SPLIT'S and add to the header's change", nearUnits(got, wants(e)) && got.reduce((a, b) => a + b, 0) === unitsIn(pct(e.market + (e.group || 0) + e.own, 1, true)));
  rule(where + "each bar has its part's sign and size on one zero line", f.zero === 10 && f.bars.length === got.length && f.bars.every((b, i) => { const v = wants(e)[i], h = Math.max(1, (Math.abs(v) / top) * 9); return Math.abs(b.h - h) < 0.02 && (v >= 0 ? Math.abs(b.y + b.h - 10) < 0.02 && b.tone === "up" : Math.abs(b.y - 10) < 0.02 && b.tone === "down"); }) && new Set(f.bars.map((b) => b.tone + b.fill)).size === new Set(f.bars.map((b) => b.tone)).size);
}
const NAMED = /^Market [+\u2212]\d+\.\d%, semiconductors [+\u2212]\d+\.\d%, own [+\u2212]?\d+\.\d%$/, THREE = new RegExp(NAMED.source.replace("semiconductors", "(?:semiconductors|chips)"));
const spoken = (f) => (/^(Why .*? moved [+\u2212]\d+\.\d\d% on [A-Z][a-z]{2} \d+)\. (.*)\.$/.exec(f.label || "") || ["", "", ""]).slice(1);

const WORLDS = {
  async night(mutate, rule) {
    const w = await world({ mutate, gated: true });
    try {
      await w.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.tickerWhy);
      await settle(w.page);
      const before = await facts(w.page), bare = await w.page.evaluate(() => { const s = document.getElementById("ftWhy"); s.style.display = "none"; const y = document.getElementById("ftGMain").getBoundingClientRect().y; s.style.display = ""; return y; });
      w.open();
      await seen(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      lineRules(rule, f, NIGHT, THREE, "");
      rule("its spoken name gives the name, the change, the day and the parts", spoken(f)[0] === "Why " + T + " moved " + pct(MOVE, 2, true) + " on " + dayOf(DAY0) && NAMED.test(spoken(f)[1]) && same(partsIn(spoken(f)[1]), partsIn(f.said)));
      rule("THE LINE LANDS IN ROOM THE HEADER ALREADY HAD: nothing below it moves", before.said === null && Math.abs(before.main.y - f.main.y) < 0.5 && Math.abs(bare - f.main.y) < 0.5 && f.scroll <= 900.5);
      rule("it fits its slot, beside the last print", f.line.r <= f.slot.r + 0.5 && f.line.x >= f.slot.x - 0.5 && f.line.h >= 24 && f.font === "12px");
      rule("one read and one sheet", w.relations >= 1 && f.links === 1);
      await w.page.focus("#ftWhy > button");
      await w.page.keyboard.press("Enter");
      await settle(w.page);
      const p = await popover(w.page);
      if (!p) { rule("Enter opens the split", false); return w.errors; }
      const steps = wants(NIGHT), cum = steps.reduce((a, v) => a.concat(a[a.length - 1] + v), [0]), lo = Math.min(...cum), span = Math.max(...cum) - lo, at = (v) => (v - lo) / span;
      rule("the split is titled with the name and its day", p.title === "Why " + T + " moved" && p.day === dayOf(DAY0) && p.modal === "dialog");
      rule("THE POPOVER ADDS TO THE HEADER'S OWN FIGURE at two decimals", p.rows.length === 4 && p.rows[3].total && p.rows[3].said === f.change && p.rows.slice(0, 3).reduce((a, r) => a + unitsIn(r.said), 0) === unitsIn(f.change) && p.rows.slice(0, 3).every((r, i) => Math.abs(unitsIn(r.said) - steps[i] * 1e4) <= 1 + 1e-6));
      rule("each row names its part", p.rows.map((r) => r.name).join() === "Market,Semiconductors,Its own," + T && p.rows[0].note === "Beta 1.30, SPY +1.13%" && p.rows[1].note === "Loading 0.90, others beyond the market " + pct(Math.exp(NIGHT.group * Math.log(1 + MOVE) / MOVE / VIEW.loading) - 1, 2, true) && p.rows[3].note === null);
      rule("the steps are drawn where they fall", p.rows.slice(0, 3).every((r, i) => Math.abs(r.a - at(Math.min(cum[i], cum[i + 1]))) < 0.02 && Math.abs(r.b - at(Math.max(cum[i], cum[i + 1]))) < 0.02) && Math.abs(p.rows[3].a - at(Math.min(0, cum[3]))) < 0.02 && Math.abs(p.rows[3].b - at(Math.max(0, cum[3]))) < 0.02);
      rule("the own part stands beside its usual day, and nothing else needs saying", p.rows[2].note === formatFixed(Math.abs(NIGHT.raw) / VIEW.typical, { dp: 1 }) + " times its usual day" && p.says === null);
      rule("what usually moves it adds to the whole", p.heads[0] === "What usually moves it" && p.keys.join() === "market42%,semiconductors31%,its own27%" && Math.abs(p.shares[0] / p.shares[2] - 42 / 27) < 0.03 && Math.abs(p.shares[1] / p.shares[2] - 31 / 27) < 0.03);
      rule("the names counted are listed by the size of their move, each a link", p.heads[1] === "Semiconductors: 5 of 5 others read" && JSON.stringify(p.names.map((n) => n.slice(0, 4))) === JSON.stringify([["SYA104", "\u22123.1%", "/flows/ticker/?t=SYA104", "down"], ["SYA101", "+2.1%", "/flows/ticker/?t=SYA101", "up"], ["SYA103", "+1.8%", "/flows/ticker/?t=SYA103", "up"], ["SYA105", "+0.7%", "/flows/ticker/?t=SYA105", "up"], ["SYA102", "\u22120.4%", "/flows/ticker/?t=SYA102", "down"]]) && p.names.every((n) => n[4] >= 24));
      rule("it leads on to every group and to the move lab", JSON.stringify(p.go) === JSON.stringify([["All groups", "/flows/market/#view=relations"], ["Move lab", "#m-movelab"]]) && p.inside && p.sideways <= 0);
      await w.page.keyboard.press("Escape");
      await settle(w.page);
      rule("Escape closes it and the line has the focus back", (await popover(w.page)) === null && (await facts(w.page)).focus === true);
      await w.page.evaluate(({ card, move }) => { window.__first = document.querySelector("#ftWhy > button"); window.FlowsUI.tickerWhy.mount(document.getElementById("ftWhy"), { card, point: () => ({ px: 100 * (1 + move), prev: 100, live: false, readAt: null }) }); }, { card: { ticker: T, sessionDate: DAY0 }, move: 0.0512 });
      await w.page.waitForFunction(() => /\+5\.12%/.test(document.querySelector("#ftWhy > button").getAttribute("aria-label") || ""), null, { timeout: 6000 }).catch(() => {});
      await w.page.click("#ftWhy > button");
      await settle(w.page);
      const again = await popover(w.page);
      rule("A CARD PAINTED AGAIN opens the split of the card on the page, from the same line", again !== null && again.rows[3].said === "+5.12%" && w.relations === 1 && (await w.page.evaluate(() => window.__first === document.querySelector("#ftWhy > button"))));
      return w.errors;
    } finally { await w.close(); }
  },
  async tablet(mutate, rule) {
    const w = await world({ mutate, viewport: { width: 1024, height: 768 } });
    try {
      await seen(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      rule("WITH NO ROOM FOR FIGURES the line asks the question and keeps its bars", f.said === "Why it moved" && f.bars.length === 3 && f.line.r <= f.slot.r + 0.5 && NAMED.test(spoken(f)[1]));
      rule("and the page still ends at the bottom of the screen", f.scroll <= 768.5 && f.wide <= 0);
      return w.errors;
    } finally { await w.close(); }
  },
  async wide(mutate, rule) {
    const w = await world({ mutate, viewport: { width: 2560, height: 1440 }, html: DESIGNED });
    try {
      await seen(w.page);
      await settle(w.page);
      const f = await facts(w.page), mid = (b) => b.y + b.h / 2;
      lineRules(rule, f, NIGHT, NAMED, "at 2560: ");
      rule("ON A WIDE SCREEN it stands on the row of the readings, after them", Math.abs(mid(f.line) - mid(f.chips)) < 2 && f.line.x > f.chips.x + 200 && f.line.x < f.chips.x + 700 && f.last.y + f.last.h <= f.line.y + 2);
      rule("in the new design it is read at 4.5:1 or better", f.contrast >= 4.5);
      return w.errors;
    } finally { await w.close(); }
  },
  async phone(mutate, rule) {
    const w = await world({ mutate, viewport: { width: 390, height: 844 }, touch: true });
    try {
      await seen(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      lineRules(rule, f, NIGHT, NAMED, "on a phone: ");
      rule("ON A PHONE the whole line fits on a row of its own, a thumb tall", f.line.h >= 44 && f.line.r <= 390 - 15.5 && f.slot.w > 340 && f.wide <= 0 && f.font === "13px");
      await w.page.tap("#ftWhy > button");
      await settle(w.page);
      const p = await popover(w.page);
      rule("and the split opens on the screen, its names a thumb tall", p !== null && p.inside && p.sideways <= 0 && p.rows.length === 4 && p.names.length === 5 && p.names.every((n) => n[4] >= 44));
      return w.errors;
    } finally { await w.close(); }
  },
  async small(mutate, rule) {
    const w = await world({ mutate, viewport: { width: 320, height: 700 }, touch: true });
    try {
      await seen(w.page);
      await settle(w.page);
      const f = await facts(w.page);
      rule("on the narrowest phone the group's name gives way, not the figures", /^Market [+\u2212]\d+\.\d%, (chips|group) [+\u2212]\d+\.\d%, own [+\u2212]?\d+\.\d%$/.test(f.said || "") && f.line.r <= f.slot.r + 0.5 && f.wide <= 0);
      return w.errors;
    } finally { await w.close(); }
  },
  async states(mutate, rule) {
    const errors = [];
    const said = async (name, read, check, over = {}) => {
      const w = await world({ mutate, read, ...over });
      try { await seen(w.page); await settle(w.page); await check(await facts(w.page), w); errors.push(...w.errors); } catch (e) { rule(name + " could not finish", false); } finally { await w.close(); }
    };
    await Promise.all([
      said("pending", { status: "pending", ticker: T }, (f) => rule("before the first night the line says when it comes", f.tag === "P" && f.said === "The market's part appears after tonight's run.")),
      said("short", reading(null, { status: "short", beta: null }), (f) => rule("a name with too little history says so", f.tag === "P" && f.said === "Its market split needs 120 sessions on record.")),
    ]);
    await Promise.all([
      said("alone", reading({ ...VIEW, by: null, label: null, loading: null, shared: null, share: { market: 0.42, group: 0, own: 0.58 }, others: [] }), (f) => { const e = exact({ ...VIEW, by: null, others: [] }, MOVE, Math.exp(VIEW.market.last) - 1, () => null); lineRules(rule, f, e, /^Market [+\u2212]\d+\.\d%, own [+\u2212]\d+\.\d%$/, "a name in no group: "); }),
      said("few", reading({ ...VIEW, others: VIEW.others.map((o, i) => [o[0], o[1], i < 2 ? o[2] : null]) }), async (f, w) => {
        rule("WITH TWO NAMES PRICED there is market and rest, never a guessed group", /^Market [+\u2212]\d+\.\d%, rest [+\u2212]\d+\.\d%$/.test(f.said) && f.bars.length === 2);
        await w.page.click("#ftWhy > button"); await settle(w.page);
        const p = await popover(w.page);
        rule("and the split says how many", p !== null && p.says === "Only 2 of its 5 group names are priced now." && p.rows.map((r) => r.name).join() === "Market,The rest," + T);
      }),
    ]);
    await Promise.all([
      said("failed", reading(VIEW), async (f, w) => {
        rule("a read that failed says so and can be asked again", f.tag === "BUTTON" && f.said === "The split could not be read. Try again.");
        await w.page.click("#ftWhy > button");
        await w.page.waitForFunction(() => document.querySelector("#ftWhy .wy-bars"), null, { timeout: 8000 }).catch(() => {});
        rule("and the second read is drawn", THREE.test((await facts(w.page)).said || "") && w.relations >= 2);
      }, { fail: 1 }),
      (async () => {
        const w = await world({ mutate, ticker: "SPY", read: { ...relationsOf(RELATIONS, "SPY"), split: null } });
        try { await w.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.daysLike !== undefined || document.querySelector('#ftDock .ft-dock-b')); await settle(w.page); const f = await facts(w.page); rule("THE MARKET FUND has no market part, and no line", f.hidden === true && f.said === null); errors.push(...w.errors); } finally { await w.close(); }
      })(),
    ]);
    return errors;
  },
  async lost(mutate, rule) {
    const w = await world({ mutate, sheet: "missing" });
    try {
      await w.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.tickerWhy);
      await w.page.waitForTimeout(400);
      rule("with its sheet lost the line is left out, never drawn unstyled", (await facts(w.page)).said === null);
      return w.errors;
    } finally { await w.close(); }
  },
  async live(mutate, rule) {
    const S0 = CARD.panels.pricedMove.spot, live = { now: OPEN, px: S0 * 1.021, prev: S0, strips: new Date(OPEN - 4 * 60000).toISOString() };
    const w = await world({ mutate, live });
    const step = async (ms) => { live.now += ms; await w.page.clock.runFor(ms); await w.page.waitForTimeout(80); await settle(w.page); };
    try {
      await w.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.tickerWhy);
      for (let i = 0; i < 12 && !THREE.test((await facts(w.page)).said || ""); i++) await step(5000);
      const f = await facts(w.page), e = exact(VIEW, live.px / live.prev - 1, liveChange("SPY"), liveChange);
      lineRules(rule, f, e, THREE, "in the session: ");
      rule("IN THE SESSION it splits the header's own live change", f.change === pct(live.px / live.prev - 1, 2, true) && (f.label || "").includes("on " + dayOf(DAY)) && w.strips === 1);
      await w.page.focus("#ftWhy > button");
      await w.page.evaluate(() => { window.__line = document.querySelector("#ftWhy > button"); });
      live.px = S0 * 0.987;
      for (let i = 0; i < 16 && (await facts(w.page)).change !== pct(-0.013, 2, true); i++) await step(5000);
      const g = await facts(w.page), e2 = exact(VIEW, live.px / live.prev - 1, liveChange("SPY"), liveChange);
      lineRules(rule, g, e2, THREE, "after a tick: ");
      rule("a tick rewrites the same line and leaves the focus on it", g.said !== f.said && g.focus === true && (await w.page.evaluate(() => window.__line === document.querySelector("#ftWhy > button"))));
      await step(17 * 60000);
      for (let i = 0; i < 14; i++) await step(5000);
      const late = await facts(w.page);
      rule("WHEN THE OTHER PRICES GO OLD the night's split stands in and names its day", new RegExp("^" + dayOf(DAY0) + ": market ").test(late.said || "") && nearUnits(partsIn(late.said), wants(NIGHT)));
      return w.errors;
    } finally { await w.close(); }
  },
  async forced(mutate, rule) {
    const w = await world({ mutate });
    try {
      await seen(w.page);
      await w.page.emulateMedia({ forcedColors: "active" });
      await w.page.click("#ftWhy > button");
      await settle(w.page);
      const c = await w.page.evaluate(() => { const probe = document.createElement("i"); probe.style.color = "CanvasText"; document.body.append(probe); const ink = getComputedStyle(probe).color; probe.remove(); return { ink, bars: [...document.querySelectorAll(".wy-bar")].map((n) => getComputedStyle(n).fill), zero: getComputedStyle(document.querySelector(".wy-zero")).stroke, tracks: [...document.querySelectorAll(".wy-track i")].map((n) => getComputedStyle(n).backgroundColor), shares: [...document.querySelectorAll(".wy-share i")].map((n) => getComputedStyle(n).backgroundColor) }; });
      rule("in forced colours the bars and the steps take the reader's ink, and the shares stay apart", c.bars.length === 3 && c.bars.every((v) => v === c.ink) && c.zero === c.ink && c.tracks.length === 4 && c.tracks.every((v) => v === c.ink) && new Set(c.shares).size === 3);
      return w.errors;
    } finally { await w.close(); }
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

for (const name of Object.keys(WORLDS)) {
  const t0 = Date.now(), bad = await battery([name]);
  if (process.env.WHY_SHOW) console.log(`  ${name} world ${Date.now() - t0} ms ${bad.join(" | ")}`);
  eq(bad, [], `WHY IT MOVED, the ${name} world: every rule holds on the served files`);
}

{
  ok(new RegExp('<i hidden data-defer="why" data-src="/assets/js/flows-ticker-why\\.js\\?v=\\d+" data-css="/assets/css/flows-ticker-why\\.css\\?v=\\d+"></i>').test(PLAIN) && !/<script[^>]+flows-ticker-why/.test(PLAIN), "THE PAGE declares the line's deferred group with its sheet, and ships no script for it");
  const css = text(SHEET);
  ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css) && !/\/\*/.test(css) && !/#[0-9a-fA-F]{6}\b/.test(PURE), "THE SHEET AND THE SCRIPT hold no colour literal and no comment");
}

for (const [name, worlds, mutate] of PLANTS) {
  const bad = await battery(worlds, mutate);
  assert.ok(bad.length > 0, `PLANTED, ${name}: no rule caught it`);
  if (process.env.WHY_SHOW) console.log(`  planted ${name}: ${bad[0]}`);
  planted++;
}

await browser.close();
console.log(`✓ flows-why-render: ${checks} assertions, ${planted} planted wrong builds caught; the page's split is the leaf's on 3,000 worlds, the printed parts add to the header's change, and the line holds at 320, 390, 1024, 1440 and 2560 px, in the session and after it.`);
