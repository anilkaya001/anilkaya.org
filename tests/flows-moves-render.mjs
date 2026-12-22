import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import * as M from "../shared/flows-moves0.js";
import { rarityText } from "../shared/flows-targets.js";
import * as SIG from "../shared/flows-moves-sig.js";
import { flowsPageRows, FLOWS_PAGE_SLUGS } from "../server/routes/flows-pages.js";
import { HttpError } from "../server/http.js";
import * as FX from "./lib/moves-fixture.mjs";
import { HORIZON_SESSIONS, horizonWords } from "../shared/flows-horizon.js";
import { bootUI } from "./lib/ui-boot.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const PART = (() => { const m = /^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
ok(PART[1] >= 1 && PART[0] >= 0 && PART[0] < PART[1], "the part is i/n with i from 1 to n");
const mine = (i) => i % PART[1] === PART[0];

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const HTML = PAGES.designShell(PAGES.movesPage({ username: "test" }), true);
const JS = fs.readFileSync(path.join(ROOT, "assets/js/flows-moves.js"), "utf8");
const SCENE = fs.readFileSync(path.join(ROOT, "assets/js/flows-lux-moves.js"), "utf8");
const CSS = fs.readFileSync(path.join(ROOT, "assets/css/flows-moves.css"), "utf8");
const BASE = fs.readFileSync(path.join(ROOT, "assets/css/base.css"), "utf8");
const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(|(?<![-\w])(?:white|black|red|green|blue|gray|grey|orange|yellow)(?![-\w])/;
const COLOUR_FN = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(/;
const FORBID = /\b(unusual|alert|alerts|screen|rare|sigma|radar)\b|\bat (the )?(ask|bid)\b/i;
const NOT_BUILT = /\bq\s*(<=|≤|<)|\bNOW\b|\bHawkes\b|1 in [\d,]+ of/;
const MINUS = "−", DASH = "—";
const SQRT252 = Math.sqrt(252);
const carried = (src, sentence) => sentence.split(String(HORIZON_SESSIONS)).every((piece) => src.includes(JSON.stringify(piece).slice(1, -1)));
const stripHtml = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<dialog class="ui-pal qb"[\s\S]*?<\/dialog>/, "").replace(/<aside class="fx-side"[\s\S]*?<\/aside>/, "");

const wrangler = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
ok(/^FLOWS_MOVES = "on"$/m.test(wrangler), "the switch ships on: the owner opened the Moves page to every member on 2026-10-12");

{
  const text = stripHtml(HTML);
  eq((HTML.match(/<h1[ >]/g) || []).length, 1, "one h1");
  ok(/<title>Flows — Moves<\/title>/.test(HTML), "the title says Moves");
  ok(/<h1 id="fxTitle">Moves<\/h1>/.test(HTML) && /data-fx-hero/.test(HTML), "and so does the heading");
  ok(!FORBID.test(text), "no forbidden word in the page's own text, title or description");
  ok(!NOT_BUILT.test(text) && !NOT_BUILT.test(JS + SCENE), "no q, no flagged, no Hawkes and no boundary claim anywhere in the page or script");
  const nav = /<aside class="fx-side"[\s\S]*?<\/aside>/.exec(HTML)[0];
  ok(/href="\/flows\/moves\/"[^>]*aria-current="page"/.test(nav) && nav.includes(">Moves<"), "the rail names Moves on its own page");
  ok(/href="\/flows\/moves\/"/.test(PAGES.marketPage({ username: "test" })), "and every other page links it in the rail");
  ok(/\/assets\/js\/flows-lux-moves\.js\?v=\d+/.test(HTML) && /\/assets\/js\/flows-moves\.js\?v=\d+/.test(HTML) && /\/assets\/css\/flows-moves\.css\?v=\d+/.test(HTML), "the picture, the controller and the sheet are versioned");
  ok(HTML.indexOf("flows-lux-moves.js") < HTML.indexOf("/flows-moves.js") && HTML.indexOf("/flows-lux.js") < HTML.indexOf("flows-lux-moves.js"), "the kit runs before the picture and the picture before the page");
  ok(!/flows-feeds\.css|<script[^>]*flows-chart\.js/.test(HTML), "no feeds sheet and no chart script; the bar names the chart library for its answers and loads it with them");
  ok(/data-flows-page="moves"/.test(HTML), "the page owns the one-screen shell hook");
  for (const w of M.HEADER_SENTENCES) ok(M.wordCount(w) <= M.HEADER_WORDS_MAX, "a header sentence stays inside fourteen words: " + w);
  ok(!FORBID.test(M.HEADER_SENTENCES.join(" ")), "and uses none of the forbidden words");
  for (const w of [M.LINE, M.CAPTION, ...M.RADAR_SENTENCES]) ok(JS.includes(JSON.stringify(w).slice(1, -1)), "the controller carries the leaf's sentence: " + w);
  eq(bootUI().F.horizon(HORIZON_SESSIONS).apart, M.APART, "the page kernel prints the leaf's sentence for the earnings window");
  ok(!JS.includes(M.APART) && !/\b21\b/.test(JS), "and the controller carries no window of its own");
  for (const w of [M.SECTORS_LINE, M.MEDIAN_NOTE, M.BEYOND_NOTE, M.SHARE_NOTE, M.LEFT_OUT_NOTE, M.PINS_NOTE, M.WHY_NO_IV, M.WHY_ALL_EVENT]) ok(carried(JS, w), "the controller carries the leaf's sector sentence, around the payload's own window: " + w);
  ok(JS.includes("const SECTOR_BEYOND = 2;") && M.SECTOR_BEYOND === 2 && JS.includes('const NO_SECTOR = "No sector";') && M.NO_SECTOR === "No sector", "the line at 2 IV-days and the name of the empty sector are shared with the leaf");
  ok(!JS.includes("not yet published") && JS.includes(JSON.stringify(SIG.SIG_FLAGGED_LINE).slice(1, -1)), "the muted note is gone and the test's sentence is carried");
  ok(!/role="tab"/.test(text), "no tab hides a pane on a phone: the page scrolls there");
  for (const id of ["mvView", "mvStamp", "mvFreeze", "mvExportSlot", "mvInfoBtn", "mvNote", "mvSay", "mvFacts", "mvMain", "mvField", "mvPlot", "mvSecBox", "mvSecAxis", "mvSec", "mvSecMore", "mvSecNote", "mvLists", "mvNowH", "mvEarn", "mvDir", "mvSector", "mvClear", "mvNow", "mvRail", "mvDetail", "mvSecDlg", "mvSecG", "mvInfoDlg", "mvCardDlg"]) ok(new RegExp('id="' + id + '"').test(HTML), "the shell carries #" + id);
  const sentences = text.replace(/<[^>]+>/g, ". ").split(/[.!?]\s+/).map((s) => s.trim()).filter((s) => s.length > 3);
  for (const s of sentences) ok(M.wordCount(s) <= 14, "a sentence of the served HTML stays short: " + s.slice(0, 60));
  ok(!COLOUR_LITERAL.test(CSS), "the sheet holds no colour literal: tokens only");
  ok(!COLOUR_FN.test(JS.replace(/&#39;/g, "")) && !COLOUR_FN.test(SCENE), "and neither does either script");
  ok(COLOUR_LITERAL.test(CSS + "\n.x { color: #fff; }") && COLOUR_LITERAL.test(CSS + "\n.x { background: rgb(1, 2, 3); }"), "and the scan catches a planted literal");
  ok(!/(^|[^-\w])transition\b/.test(CSS.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "")), "every transition sits inside no-preference");
  ok(!/\bglobalThis\.|(?<![\w.])window\.[A-Za-z]+\s*=(?!=)/.test((JS + SCENE).replace(/globalThis\.__Moves(?:Scene)?Test/g, "").replace("window.FlowsUI = Object.freeze(Object.assign({}, UI, { movesScene:", "")), "no new global");
  eq(CSS.match(/^.*overflow(?:-y)?:\s*(?:auto|scroll).*$/gm).map((l) => l.trim().split(" {")[0]), [".mv-secg"], "nothing on the page scrolls inside itself but the dialog that lists every sector");
}

{
  ok(FLOWS_PAGE_SLUGS.includes("moves"), "the route table lists the page");
  const mk = (mode, owner) => {
    const rows = flowsPageRows({ currentFlowsUser: async () => ({ username: "u" }), readFlowsSummary: async () => null, isOwner: () => owner });
    const row = rows.find((r) => r.id === "flows.pages.moves");
    return row.handler({ request: new Request("https://x.test/flows/moves/"), env: mode === undefined ? {} : { FLOWS_MOVES: mode }, url: new URL("https://x.test/flows/moves/") });
  };
  const status = async (mode, owner) => { try { return (await mk(mode, owner)).status; } catch (e) { ok(e instanceof HttpError, "a refusal is an HttpError"); return e.status; } };
  eq(await status(undefined, true), 200, "unset: the owner is served");
  eq(await status(undefined, false), 404, "unset: a member gets the 404 of an unknown page");
  eq(await status("owner", false), 404, "owner: a member gets 404");
  eq(await status("on", false), 200, "on: a member is served");
  eq(await status("off", true), 404, "off: even the owner gets 404");
  eq(await status("garbage", false), 404, "an unknown value fails closed for a member");
}

const LIST = FX.names();
const BODY = FX.universe(LIST);
const DEC = FX.decoded(BODY);
const pctT = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "") + (Math.floor((Math.round(Math.abs(v) * 1e4) + 5) / 10) / 10).toFixed(1) + "%";
const sgn1 = (m) => (m < 0 ? MINUS : m > 0 ? "+" : "") + Math.abs(m).toFixed(1);
const typPct = (x) => (x * 100).toFixed(x * 100 >= 10 ? 0 : 1) + "%";
const PIN = ["SPY", "QQQ"];
const quant = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.max(0, Math.ceil(0.995 * s.length) - 1)] : 0; };

const model = (rows) => {
  const all = [];
  for (const r of rows) {
    if (!(r.iv > 0)) continue;
    const m = r.chg / (r.iv / SQRT252);
    const z = r.sig > 0 ? Math.log1p(r.chg) / r.sig : null;
    all.push({ ...r, m, a: Math.abs(m), z, event: (Number.isInteger(r.ed) && r.ed >= 0 && r.ed <= 21) || (Number.isInteger(r.rd) && r.rd >= 0 && r.rd <= 1) || (Number.isInteger(r.rdMax) && r.rdMax >= 0 && r.rdMax <= 2) });
  }
  const plotted = all.filter((x) => x.z !== null);
  const xmax = Math.min(12, Math.max(3, Math.ceil(quant(plotted.map((x) => Math.abs(x.z))))));
  const ymax = Math.min(10, Math.max(3, Math.ceil(quant(plotted.map((x) => x.a)))));
  const capMax = Math.max(0, ...plotted.filter((x) => !PIN.includes(x.t)).map((x) => x.cap || 0));
  return { all, plotted, xmax, ymax, capMax };
};
const byA = (a, b) => b.a - a.a || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0);
const rarityFull = (x) => {
  if (!(x.sig > 0)) return null;
  const lr = Math.abs(Math.log1p(x.chg));
  const level = lr >= 3 * x.sig ? 3 : lr >= 2 * x.sig ? 2 : 0;
  const hits = level === 3 ? x.f3 : level === 2 ? x.f2 : null;
  if (!level || hits === null || !Number.isInteger(hits) || hits < 0 || hits > 252) return null;
  return rarityText({ k: level, sigmaRef: x.sig, route: "empirical", hits });
};
const whyOf = (x) => (!(x.sig > 0) ? "no typical day" : x.chg === null || x.chg <= -1 ? "no move" : Math.abs(Math.log1p(x.chg)) < 2 * x.sig ? "under 2x" : "no count");
const chipOf = (full, x) => (full === null ? DASH + " " + whyOf(x) : /rarer than 1 in 250/.test(full) ? "beyond 1 in 250" : /about (1 in \d+)/.exec(full)[1]);

{
  const sandbox = { globalThis: null };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(JS, sandbox);
  const T = sandbox.__MovesTest;
  ok(T && typeof T.rarityParts === "function", "the page exposes its pure functions only where there is no document");
  ok(typeof T.peerParts === "function", "the parts of the move are among them");
  {
    const dayOf = (i) => new Date(Date.parse("2025-06-02T00:00:00Z") + i * 864e5).toISOString().slice(0, 10);
    const bars = (n) => Array.from({ length: n }, (_, i) => [dayOf(i), 40 + i, 60 + i, 30 + i, 50 + i * 0.25, 1000 + i]);
    const overlay = (n) => ({ rows: Array.from({ length: n }, (_, i) => ({ d: dayOf(i), close: 900 + i })) });
    const cardWith = (candles, rows, breaks) => ({ panels: { context: candles === null ? undefined : { status: "ok", candles, breaks }, scoreOverlay: rows === null ? undefined : rows } });
    const want = (n, from) => Array.from({ length: n }, (_, i) => [dayOf(from + i), 50 + (from + i) * 0.25]);
    const battery = (X) => {
      const bad = [];
      const same = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(m); };
      same(X.closesOf(cardWith(bars(400), overlay(0))), want(252, 148), "a card with daily bars and no score history draws its last 252 closes");
      same(X.closesOf(cardWith(bars(251), overlay(30))), want(251, 0), "daily bars win over score history");
      same(X.closesOf(cardWith(bars(12), null)), want(12, 0), "fewer bars are all drawn, oldest first");
      const holed = bars(30);
      holed[29][4] = null;
      holed[27] = null;
      holed[25][0] = 20260130;
      same(X.closesOf(cardWith(holed, null)).length, 27, "a bar with no close, no row or no date is left out, never drawn at zero");
      same(X.closesOf(cardWith(holed, null)).some((r) => r[1] === null || typeof r[0] !== "string"), false, "and no null reaches the line");
      same(X.closesOf(cardWith(holed, null)).slice(-1)[0], [dayOf(28), 50 + 28 * 0.25], "so the line ends at the last close the card holds");
      same(X.closesOf(cardWith(bars(1), overlay(30))), Array.from({ length: 30 }, (_, i) => [dayOf(i), 900 + i]), "one bar is no line, so score history stands in");
      same(X.closesOf(cardWith(null, overlay(300))).length, 252, "a card with no context panel falls back to score history");
      same(X.closesOf(cardWith(bars(60), null, [{ date: dayOf(20), factor: 4 }, { date: dayOf(41), factor: 2 }])), want(19, 41), "a year with a split starts at the latest split, so no line falls by a factor nobody traded");
      same(X.closesOf(cardWith(bars(60), null, [{ date: "2020-01-02" }, null])), want(60, 0), "and a split before the first bar cuts nothing");
      same(X.closesOf(cardWith(null, null)), [], "a card with neither has no closes");
      same(X.closesOf(null), [], "and no card has none");
      return bad;
    };
    eq(battery(T), [], "THE YEAR READS THE CARD'S DAILY BARS from the latest split on, and score history only when there are none");
    for (const [why, from, to] of [
      ["the daily bars ignored", "if (bars.length >= 2) {", "if (false) {"],
      ["the oldest closes kept", ".map((r) => [day(r), close(r)]).slice(-SESSIONS);", ".map((r) => [day(r), close(r)]).slice(0, SESSIONS);"],
      ["a bar with no close kept", "typeof day(r) === \"string\" && num(close(r)) !== null)", "typeof day(r) === \"string\")"],
      ["the open drawn for the close", "(k) => k[0], (k) => k[4])", "(k) => k[0], (k) => k[1])"],
      ["one bar counted as a line", "if (bars.length >= 2) {", "if (bars.length >= 1) {"],
      ["a month, not a year", ".map((r) => [day(r), close(r)]).slice(-SESSIONS);", ".map((r) => [day(r), close(r)]).slice(-21);"],
      ["a split drawn as a fall", "(cuts.has(r[0]) ? i : from)", "(false ? i : from)"],
      ["the first split kept, not the latest", "(cuts.has(r[0]) ? i : from)", "(cuts.has(r[0]) && !from ? i : from)"],
    ]) {
      ok(JS.split(from).length === 2, `the planted build "${why}" targets one line`);
      const sb = { globalThis: null };
      sb.globalThis = sb;
      vm.runInNewContext(JS.replace(from, to), sb);
      ok(battery(sb.__MovesTest).length > 0, `the closes battery fails the planted build "${why}"`);
    }
  }
  for (const w of [...M.PARTS_SENTENCES, ...Object.values(M.PARTS_LABELS)]) ok(JS.includes(JSON.stringify(w).slice(1, -1)), "the controller carries the leaf's parts wording: " + w);
  ok(M.PEER_MIN === 10 && JS.includes("const PEER_MIN = 10;") && M.MAD_SCALE === 1.4826 && JS.includes("const MAD_SCALE = 1.4826;"), "the page and the leaf share the ten-peer floor and the 1.4826 scale of the median absolute deviation");
  for (const w of M.PARTS_SENTENCES) ok(M.wordCount(w) <= M.HEADER_WORDS_MAX && !FORBID.test(w), "a parts sentence stays inside fourteen words and uses no forbidden word: " + w);
  {
    const rnd = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const r = rnd(20261026);
    const SECS = ["A", "B", "C", null];
    let worlds = 0, subjects = 0, withPeers = 0, without = 0;
    for (let w = 0; w < 400; w++) {
      const rows = [];
      const n = Math.floor(r() * 120);
      for (let i = 0; i < n; i++) rows.push({ t: "T" + i, chg: r() < 0.08 ? null : Math.round((r() - 0.5) * 0.2 * 1e4) / 1e4, sector: SECS[Math.floor(r() * 4)] });
      if (r() < 0.7) rows.push({ t: "SPY", chg: r() < 0.1 ? null : Math.round((r() - 0.5) * 0.04 * 1e4) / 1e4, sector: SECS[Math.floor(r() * 3)] });
      if (r() < 0.7) rows.push({ t: "QQQ", chg: Math.round((r() - 0.5) * 0.04 * 1e4) / 1e4, sector: SECS[Math.floor(r() * 3)] });
      worlds++;
      for (const row of rows) {
        const a = T.peerParts(rows, row.t);
        const b = M.partsOf(rows, row.t);
        subjects++;
        if (b === null) { eq(a, null, "a name with no change has no parts: " + row.t); continue; }
        if (b.peers) withPeers++; else without++;
        eq(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), "the page's parts equal the leaf's for " + row.t + " in world " + w);
        if (b.parts.length) eq(b.parts.reduce((s, p) => s + p.tenths, 0), b.total, "the parts add to the rounded move exactly in world " + w);
      }
    }
    ok(worlds === 400 && subjects > 5000 && withPeers > 300 && without > 300, "the equality held over " + subjects + " subjects, " + withPeers + " with peers and " + without + " without");
    const world = [{ t: "S", chg: 0.031, sector: "X" }, { t: "SPY", chg: 0.004, sector: "X" }, ...[0.002, 0.005, 0.008, 0.010, 0.012, 0.012, 0.014, 0.016, 0.020, 0.030].map((c, i) => ({ t: "P" + i, chg: c, sector: "X" }))];
    const hand = T.peerParts(world, "S");
    eq(JSON.parse(JSON.stringify(hand.parts.map((p) => p.tenths))), [4, 8, 19], "hand worked: market 0.4, peers 0.8 above it, the name 1.9 above its peers");
    ok(Math.abs(hand.peers.median - 0.012) < 1e-15 && Math.abs(hand.peers.spread - 1.4826 * 0.004) < 1e-12 && Math.abs(hand.peers.z - 0.019 / (1.4826 * 0.004)) < 1e-9, "median 0.012, spread 1.4826 x 0.004 and z 3.2038");
    eq(T.peerParts(world.filter((x) => x.t !== "P0"), "S").peers, null, "nine peers give none");
    eq(T.peerParts(world.map((x) => (x.t === "P0" ? { ...x, chg: null } : x)), "S").peerWhy, "9 peers, needs 10.", "a null change is not a peer and is never a zero");
    eq(T.peerParts([{ t: "S", chg: 0.01, sector: "X" }, ...Array.from({ length: 10 }, (_, i) => ({ t: "P" + i, chg: 0.01, sector: "X" }))], "S").peers.z, null, "a zero spread has no z, not infinity");
    eq(T.peerParts([{ t: "S", chg: null, sector: "X" }], "S"), null, "a name with no change has no parts");
  }
  {
    const IV = Math.sqrt(252);
    const toLeaf = (rows) => rows.map((x) => ({ t: x.t, chg: x.chg, iv30p: x.iv, ed: x.ed, sector: x.sector }));
    const strip = (v) => JSON.parse(JSON.stringify(v.map(({ key, ...rest }) => rest)));
    const rnd = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const q = rnd(20261028);
    const NAMES = ["Alpha", "Beta", "Gamma", null, "Delta"];
    let worlds = 0, sectors = 0, empties = 0;
    for (let w = 0; w < 300; w++) {
      const rows = [];
      const n = Math.floor(q() * (w % 4 === 0 ? 8 : 90));
      for (let i = 0; i < n; i++) rows.push({ t: "T" + i, chg: q() < 0.06 ? null : Math.round((q() - 0.5) * 0.3 * 1e4) / 1e4, iv: q() < 0.08 ? (q() < 0.5 ? null : 0) : Math.round((0.15 + q() * 0.6) * 1e4) / 1e4, sector: NAMES[Math.floor(q() * 5)], ed: q() < 0.2 ? Math.floor(q() * 40) : null });
      if (q() < 0.6) rows.push({ t: "SPY", chg: 0.5, iv: 0.2, sector: "Alpha", ed: null });
      if (q() < 0.6) rows.push({ t: "QQQ", chg: -0.5, iv: 0.2, sector: "Beta", ed: null });
      const got = T.sectorStats(rows.map((r) => ({ ...r, event: M.eventInside({ ed: r.ed }) })), HORIZON_SESSIONS);
      const want = M.sectorStats(toLeaf(rows));
      worlds++;
      sectors += got.length;
      empties += got.filter((x) => x.median === null).length;
      eq(strip(got), JSON.parse(JSON.stringify(want)), "the page's sector figures equal the leaf's in world " + w);
      eq(JSON.parse(JSON.stringify(got.map((x) => x.key))), want.map((x) => (x.name === M.NO_SECTOR ? "__none" : x.name)), "and each row carries the key the sector filter uses, in world " + w);
    }
    ok(worlds === 300 && sectors > 600 && empties > 20, "the page's sector table equals the leaf's over " + worlds + " worlds, " + sectors + " sectors and " + empties + " with no median");
    const edge = (list) => JSON.parse(JSON.stringify(T.sectorStats(list.map((m, i) => ({ t: "E" + i, chg: m, iv: IV, sector: "X", ed: null, event: false })))))[0];
    eq(edge([2, -2]).beyond, 0, "the page: exactly 2 and exactly -2 are not beyond 2");
    eq(edge([2.01]).beyond, 1, "and 2.01 is");
    eq(edge([-2.01]).beyond, 1, "and -2.01");
    const flagged = (list, hz = HORIZON_SESSIONS, j = 0) => list.map((r) => ({ ...r, event: M.eventInside(r, hz, j) }));
    eq(T.sectorStats(flagged([{ t: "A", chg: 1, iv: IV, sector: "X", ed: 21 }, { t: "B", chg: 1, iv: IV, sector: "X", ed: 22 }]), HORIZON_SESSIONS)[0].n, 1, "the page: 21 sessions is inside the earnings window and 22 is not");
    eq(T.sectorStats(flagged([{ t: "A", chg: 1, iv: IV, sector: "X", ed: null, rd: 1 }, { t: "B", chg: 1, iv: IV, sector: "X", ed: null, rd: 2 }]), HORIZON_SESSIONS)[0].n, 1, "and a name that reacted a session ago is set apart where one that reacted two ago is not");
    eq(T.sectorStats([{ t: "A", chg: 1, iv: IV, sector: "X", event: true }], 30)[0].why, "Every measured name reports within 30 sessions.", "and the sentence for a sector with nothing left carries the payload's own window");
    for (const [b, n] of [[0, 5], [1, 300], [1, 200], [3, 8], [5, 5], [0, 0], [2, 1], [-1, 5], [1.5, 5]]) eq(T.shareText(b, n), M.shareText(b, n), "the page's share text equals the leaf's for " + b + " of " + n);
  }
  for (const level of [2, 3]) {
    for (let hits = 0; hits <= 252; hits++) {
      const sig = 0.02;
      const x = { chg: Math.expm1(level * sig + 0.001), sig, f2: level === 2 ? hits : 99, f3: level === 3 ? hits : 99 };
      const got = T.rarityParts(x);
      const want = rarityText({ k: level, sigmaRef: sig, route: "empirical", hits });
      eq(got.text, want, "the rarity sentence equals the leaf's rarityText at level " + level + ", " + hits + " of 252");
      eq(got.short, chipOf(want), "and its short form is the leaf's own phrase at " + hits);
    }
  }
  eq(T.rarityParts({ chg: 0.03, sig: 0.02, f2: null, f3: null }), null, "a missing count is no sentence, never a guess");
  eq(T.rarityParts({ chg: 0.03, sig: null, f2: 3, f3: 1 }), null, "a missing typical day is no sentence");
  eq(T.rarityParts({ chg: 0.019, sig: 0.01, f2: 3, f3: 1 }), T.rarityParts({ chg: 0.019, sig: 0.01, f2: 3, f3: 1 }), "deterministic");
  eq(T.rarityParts({ chg: 0.0199, sig: 0.01, f2: 3, f3: 1 }), null, "a simple change that is 1.99 typical days has no count");
  eq(T.rarityParts({ chg: 0.0201, sig: 0.01, f2: 3, f3: 1 }), null, "and so has one of 2.01 typical days that is 1.99 as a log return: the counts are on log returns");
  eq(T.rarityParts({ chg: -1.5, sig: 0.01, f2: 3, f3: 1 }), null, "a change of minus 100% or worse has no log return and no sentence");
  for (const [chg, iv] of [[-0.031, 0.35], [0.0231, 0.3], [0, 0.3], [-0.08, 0.4]]) eq(T.ivDays(chg, iv), M.ivDays(chg, iv), "ivDays equals the leaf for " + chg + " / " + iv);
  for (const bad of [null, 0, -1, NaN, "0.3"]) eq(T.ivDays(0.02, bad), null, "ivDays of " + String(bad) + " is null");
  eq(T.signed(-1.04), MINUS + "1.0", "a negative prints U+2212");
  eq(T.signed(0), "0.0", "zero prints no sign");
  const rows = DEC.map((r) => ({ t: r.t, chg: r.chg, iv30p: r.iv, sig: r.sig, cap: r.cap }));
  const pts = rows.map((r) => M.radarPoint(r)).filter(Boolean);
  const mine = model(DEC);
  const fromLeaf = M.radarDomain(pts);
  eq(fromLeaf, { xmax: mine.xmax, ymax: mine.ymax }, "the leaf's domain equals the independent quantile rule");
  const jj = (v) => JSON.parse(JSON.stringify(v));
  const fromPage = jj(T.domainOf(mine.all.map((x) => ({ z: x.z, a: x.a }))));
  eq(fromPage, fromLeaf, "and the page's domain equals the leaf's");
  eq(jj(T.domainOf([])), { xmax: 3, ymax: 3 }, "an empty field has the smallest domain");
  eq(jj(T.domainOf([{ z: 99, a: 99 }])), { xmax: 12, ymax: 10 }, "the domain is capped at 12 and 10");
  for (const r of [2.5, 4, 7, 14]) {
    for (const dir of ["up", "dn", "fl"]) {
      const d = T.markerPath(dir, r);
      let area;
      if (dir === "fl") area = Math.PI * r * r;
      else {
        const n = (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) || []).map(Number);
        const pts2 = [[n[0], n[1]], [n[2], n[3]], [n[4], n[5]]];
        area = Math.abs(pts2[0][0] * (pts2[1][1] - pts2[2][1]) + pts2[1][0] * (pts2[2][1] - pts2[0][1]) + pts2[2][0] * (pts2[0][1] - pts2[1][1])) / 2;
        ok(dir === "up" ? pts2[0][1] < 0 : pts2[0][1] > 0, "a triangle points " + dir);
      }
      ok(Math.abs(area - Math.PI * r * r) < 1e-6 * area + 1e-9, "a " + dir + " marker has the area of a circle of radius " + r);
    }
  }
  ok(T.radiusOf(null, 1, 14) === 2.5 && T.radiusOf(1, 1, 14) === 14 && Math.abs(T.radiusOf(0.25, 1, 14) - 7) < 1e-12 && T.radiusOf(1e-9, 1, 14) === 2.5, "the radius is the square root of cap over the largest, floored at 2.5 px");
}


const BELL = [2, 3].map((k) => { let area = 0; for (let i = 0; i < 80000; i++) { const z = k + (i + 0.5) * 1e-4; area += Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI) * 1e-4; } return [k, 2 * area]; });
class Found extends Error {}
function sceneBattery(src, early) {
  const bad = [], t = (c, m) => { if (c || bad.includes(m)) return; bad.push(m); if (early) throw new Found(m); };
  try { sceneChecks(src, t); } catch (e) { if (!(e instanceof Found)) bad.push("threw: " + e.message); }
  return bad;
}
function sceneChecks(src, t) {
  const sb = { globalThis: null };
  sb.globalThis = sb;
  vm.runInNewContext(src, sb);
  const X = sb.__MovesSceneTest, phi = (z) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  let seed = 20261222;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  for (const [k, area] of BELL) t(Math.abs(X.BEYOND[k] - area) < 1e-6, "the share beyond " + k + " is both tails of the bell");
  for (const z of [-3, -0.4, 0, 1.7]) t(Math.abs(X.density(z) - phi(z)) < 1e-15, "the curve is the bell");
  for (let w = 0; w < 300; w++) {
    const raw = Array.from({ length: Math.floor(rnd() * 60) }, () => (rnd() < 0.1 ? [null, NaN, undefined, "2"][Math.floor(4 * rnd())] : Math.round(gauss() * 1.6 * 4) / 4)), v = raw.filter((q) => typeof q === "number" && Number.isFinite(q)).sort((a, b) => a - b), r = X.reading(raw), n = v.length;
    if (!n) { t(r === null, "no usable move gives no reading"); continue; }
    t(r.n === n && Math.abs(r.rms - Math.sqrt(v.map((q) => q ** 2).reduce((a, b) => a + b, 0) / n)) < 1e-12, "the size of the day is the root mean square of the usable moves");
    t(r.median === (v[Math.ceil(n / 2) - 1] + v[Math.floor(n / 2)]) / 2, "the median is the middle, or the mean of the two");
    t(r.up === v.filter((q) => q > 0).length && r.down === v.filter((q) => q < 0).length, "a flat name neither rose nor fell");
    for (const [k, g] of [[2, r.two], [3, r.three]]) t(g.up === v.filter((q) => q > k).length && g.down === v.filter((q) => q < -k).length && Math.abs(g.want - n * X.BEYOND[k]) < 1e-9, "a tail counts the names past the line on its own side, not those on it");
  }
  for (let w = 0; w < 90; w++) {
    const tight = w % 6 === 0, n = tight ? 900 : 1 + Math.floor(rnd() * 900), items = Array.from({ length: n }, (_, i) => ({ id: "T" + i, z: rnd() < 0.02 ? 9 * (rnd() - 0.5) * 3 : gauss() * 1.1, cap: rnd() < 0.1 ? null : Math.exp(20 + 9 * rnd()) }));
    const W = tight ? 340 : 330 + rnd() * 2100, H = tight ? 50 : 90 + rnd() * 700, o = { lim: rnd() < 0.5 ? 4.25 : 3.5, side: 50 + rnd() * 60, max: 9 + rnd() * 12, min: 2.5 + rnd() * 2 }, G = X.pile(items, W, H, o);
    const by = new Map(items.map((q) => [q.id, q])), cols = new Map(), clampZ = (z) => Math.max(-o.lim, Math.min(o.lim, z));
    t(G.lights.length === n && new Set(G.lights.map((l) => l.id)).size === n, "every name is one light");
    t(Math.abs(G.U - (W - 2 * o.side) / (2 * o.lim)) < 1e-9 && G.cx === W / 2, "an implied day has one width");
    t(G.p <= o.max + 1e-9 && G.p >= o.min - 1e-9 && G.step <= G.p + 1e-9 && G.tall * G.step <= H + 1e-6, "the tallest stack ends inside the picture");
    for (const l of G.lights) {
      t(Math.abs(l.x - (G.cx + clampZ(by.get(l.id).z) * G.U)) <= G.p / 2 + 1e-9, "a light stands within half a column of its own move, a name past the axis at its edge");
      t(Math.abs(l.y - (l.row + 0.5) * G.step) < 1e-9, "a light sits on the one under it");
      if (!cols.has(l.col)) cols.set(l.col, []);
      cols.get(l.col).push(l);
    }
    for (const list of cols.values()) {
      const s = list.slice().sort((a, b) => a.row - b.row);
      t(s.every((l, i) => l.row === i), "a stack has no hole and no two lights on one spot");
      t(s.every((l, i) => !i || (by.get(s[i - 1].id).cap || 0) >= (by.get(l.id).cap || 0)), "the largest companies stand at the foot of a stack");
    }
    t([...cols].every(([c, l]) => G.tops.get(c) === l.length), "each column knows its height");
    const again = X.pile(items.slice().reverse(), W, H, o);
    t(JSON.stringify(again.lights.map((l) => [l.id, l.col, l.row]).sort()) === JSON.stringify(G.lights.map((l) => [l.id, l.col, l.row]).sort()), "the picture does not depend on the order the names came in");
    let lights = 0;
    for (let c = -Math.floor((o.lim * G.U) / G.p); c <= (o.lim * G.U) / G.p; c++) lights += X.pricedAt((c * G.p) / G.U, G) / G.step;
    t(Math.abs(lights / n - 1) < 0.01, "the curve holds as many lights as there are names");
    const core = [null, 0, 1e6, 1e9, 1e10, 1e12, 3e12].map((q) => X.coreOf(q, 3e12, G.p) / G.p);
    t(core.every((q, i) => q >= 0.2 - 1e-9 && q <= 0.44 + 1e-9 && (!i || q >= core[i - 1] - 1e-9)) && Math.abs(core[0] - 0.2) < 1e-9 && Math.abs(core[5] - 0.2 - 0.24 * 3 / Math.log10(3000)) < 1e-9 && Math.abs(core[6] - 0.44) < 1e-9, "a larger company is a larger light, inside its own column");
  }
  for (let w = 0; w < 260; w++) {
    const side = rnd() < 0.5 ? 1 : -1, W = 340 + rnd() * 1400, n = Math.floor(rnd() * 26), items = Array.from({ length: n }, (_, i) => { const x = side > 0 ? W / 2 + rnd() * W / 2 : rnd() * W / 2, one = 30 + rnd() * 20; return { id: "F" + i, x, y: 150 + rnd() * 120, foot: 280, w: [one + 90, one + 45, one] }; }).sort((a, b) => side * (b.x - a.x));
    const keep = [side > 0 ? { x0: W - 120, x1: W, y0: 0, y1: 70 } : { x0: 0, x1: 120, y0: 0, y1: 70 }], o = { side, row: 14, top: 4, x0: 0, x1: W, keep }, out = X.flags(items, o), meets = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, boxes = out.map((f) => ({ x0: f.x0, x1: f.x1, y0: f.y - 14, y1: f.y }));
    t(boxes.every((b, i) => boxes.every((c, j) => j <= i || !meets(b, c))), "no label stands on another");
    t(boxes.every((b) => !meets(b, keep[0])), "no label stands on the figure in the corner");
    t(boxes.every((b) => b.x0 >= -1e-9 && b.x1 <= W + 1e-9 && b.y0 >= 4 - 1e-9), "no label leaves the picture");
    t(out.every((f) => { const q = items.find((i) => i.id === f.id); return f.y <= q.y && f.x === q.x; }), "a label stands over its own light, never under it");
    const room = items.find((q) => q.w.some((v) => (side > 0 ? q.x + v <= W : q.x - v >= 0)));
    if (room) t(out.length > 0 && out[0].id === room.id && out[0].cut === room.w.findIndex((v) => (side > 0 ? room.x + v <= W : room.x - v >= 0)), "the furthest name is named first, in the longest words that fit");
  }
}
eq(sceneBattery(SCENE), [], "THE PICTURE'S ARITHMETIC: the bell, the day's reading, the stacks, the curve's area, the sizes and the labels");
const SCENE_PURE = [
  ["one tail for two", "2: 0.0455003", "2: 0.0227501"],
  ["the mean size for its root mean square", "a + x * x, 0) / n)", "a + Math.abs(x), 0) / n)"],
  ["the lower of two middles", "(s[m - 1] + s[m]) / 2", "s[m - 1]"],
  ["a name on the line counted past it", "v.filter((x) => x > k).length", "v.filter((x) => x >= k).length"],
  ["both tails on one side", "v.filter((x) => x < -k).length", "v.filter((x) => Math.abs(x) > k).length"],
  ["a name past the axis off the picture", "Math.round((hold(z, -lim, lim) * U) / p)", "Math.round((z * U) / p)"],
  ["a stack through the top", "const step = tall * p > H ? H / tall : p", "const step = p"],
  ["two lights on one spot", "tops.set(col, row + 1);", "tops.set(col, 1);"],
  ["small companies at the foot", "(b.cap || 0) - (a.cap || 0) ||", "(a.cap || 0) - (b.cap || 0) ||"],
  ["the curve drawn for a day's width, not a column's", "g.n * density(z) * (g.p / g.U) * g.step", "g.n * density(z) * g.step"],
  ["the curve in columns, not in lights", "* (g.p / g.U) * g.step;", "* (g.p / g.U) * g.p * 1.6;"],
  ["a light as wide as its value", "Math.log10(cap / 1e9) / Math.log10(top / 1e9)", "cap / top * 40"],
  ["labels over labels", "y = Math.min(y, r.y - o.row);", "y = Math.min(y, r.y);"],
  ["labels over the corner figure", "(o.keep || []).some((k) => meets(k, box))", "false"],
  ["a label past the edge", "q.x + v <= o.x1", "true"],
];
for (const [name, from, to] of SCENE_PURE) {
  ok(SCENE.split(from).length === 2, "the planted build changes the picture exactly once: " + name);
  ok(sceneBattery(SCENE.replace(from, to), true).length > 0, "PLANTED WRONG BUILD CAUGHT: " + name);
}

const TAP = `;(() => { const UI = window.FlowsUI, M = UI && UI.movesScene; if (!M) return; window.__strip = []; window.FlowsUI = Object.freeze({ ...UI, movesScene: Object.freeze({ ...M, field: (h, o) => (window.__field = M.field(h, o)), strip: (h, rows, o) => { window.__strip.push([h.closest("[data-sector]").dataset.sector, rows.map((q) => [q.id, q.z]), o.median]); return M.strip(h, rows, o); } }) }); })();`;
const FAKE_RT = `(() => { const UI = window.FlowsUI; const cbs = {};
  window.__rtFire = () => (cbs.px || []).forEach((f) => f());
  window.__strips = null;
  window.FlowsUI = Object.freeze({ ...UI, rt: { connect: () => ({ on: (k, f) => { (cbs[k] = cbs[k] || []).push(f); } }), feeds: () => Boolean(window.__strips), strips: () => window.__strips } }); })();`;

const CLOSES = (t) => Array.from({ length: 60 }, (_, i) => (i < 18 ? 200 - i : 40 + i) + (t.length % 3));
let CSS_OVERRIDE = null, SCENE_OVERRIDE = null, BASE_OVERRIDE = null;
async function mount(browser, w, h, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", ...(o.context || {}) });
  if (o.init) await ctx.addInitScript(o.init);
  const page = await ctx.newPage();
  if (o.now) await page.clock.setFixedTime(new Date(o.now));
  const errors = [], asked = [], cardHits = {}, state = { status: o.status || 200 };
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/assets/js/flows-rt.js") return r.fulfill({ contentType: "text/javascript", body: FAKE_RT });
    if (u.pathname === "/assets/js/flows-lux-moves.js") return r.fulfill({ contentType: "text/javascript", body: (SCENE_OVERRIDE || SCENE) + TAP });
    if (u.pathname === "/assets/js/flows-moves.js" && o.js) return r.fulfill({ contentType: "text/javascript", body: o.js });
    if (u.pathname === "/assets/css/flows-moves.css" && CSS_OVERRIDE !== null) return r.fulfill({ contentType: "text/css", body: CSS_OVERRIDE });
    if (u.pathname === "/assets/css/base.css" && BASE_OVERRIDE !== null) return r.fulfill({ contentType: "text/css", body: BASE_OVERRIDE });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: "" });
      return r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/")) asked.push(u.pathname + u.search);
    if (u.pathname === "/api/flows/universe") return r.fulfill({ contentType: "application/json", status: state.status, body: JSON.stringify(o.body || BODY), headers: { "X-Payload-Updated": String(Date.parse(FX.GENERATED_AT)) } });
    if (u.pathname === "/api/flows/closes") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ names: Object.fromEntries(u.searchParams.get("t").split(",").map((t) => [t, { c: CLOSES(t) }])) }) });
    if (u.pathname === "/api/flows/card") {
      const t = u.searchParams.get("t");
      cardHits[t] = (cardHits[t] || 0) + 1;
      if (o.cardFail && (o.cardFail === "*" || o.cardFail === t) && cardHits[t] === 1) return r.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      if (t === "NOCARD") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ status: "absent" }) });
      const card = FX.CARD(t);
      if (t === "BARECARD") { delete card.conviction; delete card.x; delete card.regime; delete card.panels.premiumTrack; }
      if (o.cardDay) card.sessionDate = o.cardDay;
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(card) });
    }
    if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    if (u.pathname === "/flows/ticker/") return r.fulfill({ contentType: "text/html", body: "<title>ticker</title><p>ticker stub</p>" });
    return r.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
  });
  await page.goto("https://example.test/flows/moves/" + (o.hash || ""));
  await page.waitForSelector("#mv[data-ready]", { timeout: 20000 });
  if (!o.empty) await page.waitForFunction(() => document.querySelectorAll("#mvNow .lx-tb .lx-tr").length > 0 && !/Reading the year/.test(document.getElementById("mvDetail").textContent), null, { timeout: 15000 }).catch(() => {});
  await settle(page);
  return { ctx, page, errors, asked, cardHits, state };
}
const settle = (page) => page.evaluate(() => new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 90)));

const fit = (page) => page.evaluate(() => {
  const se = document.scrollingElement, main = document.querySelector(".flows-main"), d = document.querySelector("dialog[open]"), r = d ? d.getBoundingClientRect() : null;
  return { down: se.scrollHeight - innerHeight, side: se.scrollWidth - innerWidth, main: main.scrollHeight - main.clientHeight, dialog: r ? r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5 : true };
});
const cut = (page) => page.evaluate(() => {
  const out = [], root = document.querySelector("dialog[open]") || document.getElementById("mv"), rolls = ".tl-scroll, .mv-secg, .body";
  for (const e of root.querySelectorAll("*")) {
    if (e.closest("svg, canvas, select, .visually-hidden") || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect();
    if (c.visibility === "hidden" || r.width < 2 || r.height < 2) continue;
    const say = (why) => out.push(why + " " + (e.id || e.className) + ": " + e.textContent.trim().slice(0, 40));
    if (c.display !== "inline" && c.overflowX !== "visible" && c.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 1) say("cut");
    const pane = e.closest(".ui-mod, dialog"), b = pane && pane.getBoundingClientRect();
    if (b && !e.closest(rolls) && (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1 || r.top < b.top - 1)) say("outside");
  }
  return out;
});

const dots = (page) => page.evaluate(() => {
  const svg = document.getElementById("mvSvg");
  if (!svg) return { pts: [], rings: [], labels: [], refs: [] };
  return {
    xmax: +svg.dataset.xmax, ymax: +svg.dataset.ymax, l: +svg.dataset.l, t: +svg.dataset.t, w: +svg.dataset.w, h: +svg.dataset.h,
    plotW: document.getElementById("mvPlot").clientWidth, plotH: document.getElementById("mvPlot").clientHeight,
    pts: Array.from(svg.querySelectorAll(".pt"), (e) => {
      const b = e.getBoundingClientRect(), s = svg.getBoundingClientRect(), hit = e.closest(".hit") || e;
      return { t: e.dataset.t, cls: e.getAttribute("class"), r: e.dataset.r === undefined ? null : +e.dataset.r, x: +e.dataset.x, y: +e.dataset.y, d: e.getAttribute("d"), cx: b.left + b.width / 2 - s.left, bw: b.width, tab: hit.getAttribute("tabindex"), role: hit.getAttribute("role"), hidden: e.getAttribute("aria-hidden"), sel: e.hasAttribute("data-sel") };
    }),
    rings: Array.from(svg.querySelectorAll(".ring"), (e) => ({ t: e.dataset.ring, r: +e.getAttribute("r") })),
    labels: Array.from(svg.querySelectorAll(".lab"), (e) => ({ t: e.dataset.lab, text: e.textContent, sel: e.getAttribute("class").includes("sel") })),
    refs: Array.from(svg.querySelectorAll(".ref"), (e) => e.dataset.ref),
    shapes: svg.querySelectorAll("path.boundary, .bound, [data-boundary]").length,
  };
});

const listRows = (page, root = "#mvNow") => page.evaluate((q) => Array.from(document.querySelectorAll(q + " .lx-tb .lx-tr")).filter((r) => r.getClientRects().length).map((r) => {
  const n = (k) => r.querySelector('[data-k="' + k + '"]'), g = (k) => (n(k) ? n(k).textContent : null), go = r.querySelector(".lx-go");
  return { t: r.querySelector(".lx-tk").textContent, chg: g("chg"), m: g("m"), td: g("td"), how: g("how"), why: n("how") ? n("how").title : null, ev: g("ev"), sec: g("sec"), label: go.getAttribute("aria-label"), on: r.dataset.on === "1", tone: n("m") ? n("m").dataset.tone || null : null, h: r.getBoundingClientRect().height };
}), root);
const rail = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector("#mvRail " + s) || document.querySelector("#mvCardDlg " + s), g = (s) => { const e = q(s); return e ? e.textContent : null; }, kv = {}, year = q(".mv-year"), svg = year && year.querySelector("svg"), tag = q(".mv-st"), pts = svg && svg.querySelector("path[fill^='url']");
  for (const r of document.querySelectorAll(".mv-kvs .kv")) kv[r.querySelector("dt").textContent] = r.querySelector("dd").textContent;
  return {
    t: document.getElementById("mvCardT").textContent, kv, big: g(".mv-ds"), days: Array.from(document.querySelectorAll(".mv-dn .lx-pair"), (e) => e.textContent), tag: tag ? tag.textContent : null, note: tag ? tag.title : null,
    say: g('[data-k="say"]'), sig: g('[data-k="sig"]'), open: q(".mv-open") ? q(".mv-open").getAttribute("href") : null, n: year ? Number(year.dataset.n || 0) : 0, year: year ? year.getAttribute("aria-label") : null, drawn: pts ? (pts.getAttribute("d").match(/[ML]/g) || []).length : 0, wait: g(".mv-wait"),
    text: document.getElementById("mvRail").textContent,
    parts: Array.from(document.querySelectorAll(".mv-pt"), (e) => ({ k: e.dataset.k, label: e.querySelector("span").textContent, v: e.querySelector("b").textContent, note: e.querySelector("em") ? e.querySelector("em").textContent : null, title: e.title })), why: g(".mv-pn"), group: q(".mv-parts") ? q(".mv-parts").getAttribute("role") : null,
  };
});
const facts = (page) => page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll("#mvFacts .mv-fact"), (r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent])));
const txt = (page, id) => page.evaluate((i) => document.getElementById(i).textContent, id);
const params = async (page) => Object.fromEntries(new URLSearchParams(await page.evaluate(() => location.hash.slice(1))));
const press = async (page, id, i) => { await page.click(`#${id} .ui-seg-i:nth-of-type(${i + 1})`); await settle(page); };
const pressed = (page, id) => page.evaluate((q) => Array.from(document.querySelectorAll("#" + q + " .ui-seg-i"), (b) => b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-checked") === "true" || b.getAttribute("aria-selected") === "true").indexOf(true), id);
const pickRow = async (page, t, root = "#mvNow") => { await page.evaluate(([q, x]) => { const r = Array.from(document.querySelectorAll(q + " .lx-tb .lx-tr")).find((e) => e.querySelector(".lx-tk").textContent === x); if (!r) throw new Error("no row for " + x); r.querySelector(".lx-go").click(); }, [root, t]); await settle(page); };
const readCard = async (page, t) => { await page.waitForFunction((x) => document.getElementById("mvCardT").textContent === x && !/Reading the year/.test(document.getElementById("mvDetail").textContent), t, { timeout: 6000 }).catch(() => {}); return rail(page); };
const strips = (page, rows, session) => page.evaluate(([r, s]) => { window.__strips = { status: "ok", fields: ["chg", "iv30p"], rows: r, session: s }; window.__rtFire(); }, [rows, session]).then(() => settle(page));
const PHONE = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const VIEWPORTS = [[1440, 820, {}], [1024, 768, {}], [390, 844, PHONE]];
const NOW = "2026-10-19T14:05:00Z";
const M0 = model(DEC);
const ranked = M0.all.filter((x) => !x.event).sort(byA), apart = M0.all.filter((x) => x.event).sort(byA);
const nearSaid = (x) => (x.rd === 0 ? "reaction day" : x.ed === 0 || x.rdMax === 1 || x.rdMax === 2 ? "time unstated" : x.rd === 1 ? "day after" : "in " + x.ed + (x.ed === 1 ? " session" : " sessions"));
const day = (() => { const v = M0.all.map((x) => x.m).sort((a, b) => a - b), n = v.length; return { n, rms: Math.sqrt(v.reduce((a, q) => a + q * q, 0) / n), median: (v[Math.ceil(n / 2) - 1] + v[Math.floor(n / 2)]) / 2, up: v.filter((q) => q > 0).length, down: v.filter((q) => q < 0).length, over: v.filter((q) => q > 2).length, under: v.filter((q) => q < -2).length, far: v.filter((q) => Math.abs(q) > 3).length }; })();
const TWO = 0.0455003, THREE = 0.0026998;

async function pageBlock(browser, js, P, same) {
  for (const [w, h, extra] of VIEWPORTS) {
    const phone = w < 900, tag = w + "x" + h, { ctx, page, errors, asked } = await mount(browser, w, h, { context: extra, js });
    const check = async (label) => {
      const f = await fit(page), c = await cut(page);
      P(f.side <= 0 && f.dialog, tag + " " + label + ": nothing runs sideways and an open dialog stays on the screen " + JSON.stringify(f));
      if (!phone) P(f.down <= 0 && f.main <= 1, tag + " " + label + ": the page is one screen " + JSON.stringify(f));
      P(c.length === 0, tag + " " + label + ": no text is cut or outside its pane: " + c.slice(0, 4).join(" | "));
    };
    await check("the field");
    await press(page, "mvView", 1);
    await check("two scales");
    await press(page, "mvView", 3);
    await check("sectors");
    await press(page, "mvView", 0);
    for (const [name, act] of [["up", () => press(page, "mvDir", 1)], ["down", () => press(page, "mvDir", 2)], ["report near", async () => { await press(page, "mvDir", 0); await press(page, "mvEarn", 1); }], ["a sector", async () => { await press(page, "mvEarn", 0); await page.selectOption("#mvSector", "Technology"); await settle(page); }]]) { await act(); await check(name); }
    await page.click("#mvClear");
    await settle(page);
    await page.click("#mvInfoBtn");
    await check("the reading dialog");
    await page.keyboard.press("Escape");
    await page.click("#mvNowNote .ui-more");
    await settle(page);
    await check("every name");
    await page.keyboard.press("Escape");
    if (phone) {
      const small = await page.evaluate(() => Array.from(document.querySelectorAll("#mv .ui-seg-i, #mv .ui-more, #mv .mv-ibtn, #mv select, #mvNow .lx-tb .lx-tr"), (b) => { const r = b.getBoundingClientRect(), a = getComputedStyle(b, "::after"), grow = a.content !== "none" && a.position === "absolute" ? -parseFloat(a.top || 0) * 2 : 0; return r.width && Math.min(r.width + grow, r.height + grow) < 39.5 ? (b.id || b.className) + ":" + b.textContent.slice(0, 12) + ":" + Math.round(r.width) + "x" + Math.round(r.height) : null; }).filter(Boolean));
      P(small.length === 0, "a thumb's controls are 40 px and more: " + small.join(" | "));
      await pickRow(page, ranked[2].t);
      await page.waitForSelector("#mvCardDlg[open]", { timeout: 4000 }).catch(() => {});
      const r = await readCard(page, ranked[2].t);
      P(r.t === ranked[2].t && await page.evaluate(() => { const d = document.getElementById("mvCardDlg"); return d.open && Math.abs(d.getBoundingClientRect().bottom - innerHeight) < 1.5 && d.contains(document.getElementById("mvRail")); }), "a tap on a row opens its card from the bottom");
      await check("the card");
      await page.click("#mvCardX");
      await settle(page);
      P(await page.evaluate(() => !document.getElementById("mvCardDlg").open && document.getElementById("mv").contains(document.getElementById("mvRail"))), "and closing it puts the card back");
    }
    P(errors.length === 0, tag + ": no page error " + errors.join(" | "));
    P(asked.every((a) => /^\/api\/flows\/(universe\?cols=t,sec,chg,iv30p,sig,f2,f3,ed,rd,mcap|card\?t=[A-Z0-9]+|closes\?t=[A-Z0-9,]+)$/.test(a)), tag + ": nothing is asked for but the universe, cards and closes: " + asked.join(","));
    P(asked.filter((a) => a.startsWith("/api/flows/universe")).length === 1 && asked.every((a) => !a.includes("closes") || a.split("=")[1].split(",").length <= 30), tag + ": the universe once, and closes for thirty names at most");
    await ctx.close();
  }
  const { ctx, page } = await mount(browser, 1440, 820, { js });
  const stamp = await txt(page, "mvStamp"), text = await page.locator("#flowsMain").innerText();
  P(stamp === "Session Oct 16 \u00b7 read Oct 17 00:31 TRT", "the stamp gives the session and the read in TRT: " + stamp);
  P(!/UTC|GMT/.test(await page.locator("body").innerText()), "no other zone is named");
  P(!FORBID.test(text) && !NOT_BUILT.test(text), "no forbidden word in the rendered text");
  P(!/(^|[\s(])-\d/.test(text) && !/NaN|undefined|\bnull\b/.test(text), "no hyphen for a minus, no NaN, undefined or null");
  await page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 15000 });
  const still = await page.evaluate(() => ({
    fades: [...document.querySelectorAll("body > canvas")].filter((c) => getComputedStyle(c).transitionDuration.split(",").some((d) => parseFloat(d) > 0)).map((c) => c.id),
    moving: document.getAnimations().map((a) => (a.animationName || a.transitionProperty || "?") + " on " + (a.effect && a.effect.target ? a.effect.target.id || a.effect.target.className.baseVal || a.effect.target.className || a.effect.target.tagName : "?") + (a.effect && a.effect.pseudoElement ? a.effect.pseudoElement : "")),
  }));
  P(still.fades.length === 0, "reduced motion: the drawn ground stands at once, with no fade to play" + (still.fades.length ? ": " + still.fades.join(", ") : ""));
  P(still.moving.length === 0, "reduced motion: nothing animates" + (still.moving.length ? ": " + still.moving.slice(0, 5).join(", ") : ""));
  await page.click("#mvInfoBtn");
  const info = await txt(page, "mvInfoB");
  P([M.X_LINE, M.Y_LINE, M.SIZE_LINE, M.REF_LINE, ...M.PARTS_SENTENCES, ...SIG.SIG_INFO_SENTENCES].every((l) => info.includes(l)), "the reading dialog holds the leaf's reading, parts and test sentences");
  P(info.includes("A typical day is the name's ordinary daily move over 252 sessions.") && !/\brobust\b/.test(info) && /divided by the implied day/.test(info) && /what options priced|more names than options priced/.test(info), "and says what an implied day, a typical day and the curve are, in plain words");
  P(!FORBID.test(info) && !NOT_BUILT.test(info) && info.includes("within " + HORIZON_SESSIONS + " sessions"), "with no forbidden word, and names the earnings window");
  for (const s of (await page.evaluate(() => Array.from(document.querySelectorAll("#mvInfoB p"), (e) => e.textContent))).join(" ").split(/(?<=\.)\s+/)) P(M.wordCount(s) <= 21, "an info sentence stays readable: " + s.slice(0, 50));
  await ctx.close();
}

async function fieldBlock(browser, js, P, same) {
  for (const [w, h, extra] of [[1440, 820, {}], [2560, 1440, {}], [390, 844, PHONE]]) {
    const tag = w + " wide", { ctx, page, errors } = await mount(browser, w, h, { context: extra, js, now: NOW });
    P((await txt(page, "mvSay")) === (day.over + day.under) + " of " + day.n + " names moved past two implied days; options priced " + Math.round(day.n * TWO) + ".", tag + ": the first line counts the names past two implied days against the bell's own count: " + await txt(page, "mvSay"));
    same(await facts(page), { "Against priced": day.rms.toFixed(2) + "\u00d7", "Beyond three": day.far + (day.n * THREE < 1 ? "" : ", priced " + Math.round(day.n * THREE)), Median: sgn1(day.median), Rose: String(day.up), Fell: String(day.down) }, tag + ": the five figures are the day's own");
    const g = await page.evaluate(() => {
      const f = window.__field.geo, host = document.getElementById("mvField"), b = host.getBoundingClientRect(), svg = host.querySelectorAll("svg"), fill = svg[0].querySelector('path[fill^="url"]');
      return { ...{ lim: f.lim, U: f.U, cx: f.cx, p: f.p, step: f.step, base: f.base, head: f.head, W: f.W, H: f.H, narrow: f.narrow, n: f.n }, lights: f.lights.map((l) => [l.id, l.x, l.y, l.q.z, l.q.event, l.q.lit]), box: [b.width, b.height],
        curve: fill.getAttribute("d").replace(/V.*$/, "").slice(1).split("L").map((q) => q.split(" ").map(Number)), hairs: Array.from(svg[0].querySelectorAll(".lx-hair"), (e) => Number(/^M([\d.]+)/.exec(e.getAttribute("d"))[1])),
        tails: Array.from(host.querySelectorAll(".mv-tail"), (e) => [e.querySelector(".mv-tail-n").textContent, e.querySelector(".mv-tail-n").getAttribute("data-tone"), Array.from(e.querySelectorAll("text"), (q) => q.textContent).slice(1)]),
        flags: Array.from(host.querySelectorAll(".mv-flag"), (e) => { const r = e.getBoundingClientRect(); return [e.dataset.t, e.textContent, r.left - b.left, r.top - b.top, r.right - b.left, r.bottom - b.top]; }) };
    });
    const clampZ = (z) => Math.max(-g.lim, Math.min(g.lim, z)), byT = new Map(M0.all.map((x) => [x.t, x]));
    same(g.lights.map((l) => l[0]).sort(), M0.all.map((x) => x.t).sort(), tag + ": every measured name is one light");
    P(g.lights.every((l) => Math.abs(l[3] - byT.get(l[0]).m) < 1e-9 && l[4] === byT.get(l[0]).event && l[5] === true), tag + ": carrying its own move in implied days and its report");
    P(g.lights.every((l) => Math.abs(l[1] - (g.cx + clampZ(l[3]) * g.U)) <= g.p / 2 + 1e-6 && l[2] <= g.base - g.head + 0.5), tag + ": it stands on its move, inside the picture");
    P(g.lights.some((l) => Math.abs(l[3]) > g.lim) && g.lights.filter((l) => Math.abs(l[3]) > g.lim).every((l) => Math.abs(Math.abs(l[1] - g.cx) - g.lim * g.U) <= g.p / 2 + 1e-6), tag + ": a name past the axis stands at its edge");
    P(g.curve.length > 90 && g.curve.every(([x, y]) => { const z = (x - g.cx) / g.U; return Math.abs(g.base - y - g.n * Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI) * (g.p / g.U) * g.step) < 0.11; }), tag + ": the curve is the bell of as many names, in lights a column");
    same(g.hairs, [-2, 2].map((z) => Math.round(g.cx + z * g.U) + 0.5), tag + ": the two lines stand at two implied days");
    same(g.tails.map((q) => [q[0], q[1], q[2]]), [[String(day.under), "down", ["fell more than two", "options priced " + Math.round(day.n * TWO / 2)]], [String(day.over), "up", ["rose more than two", "options priced " + Math.round(day.n * TWO / 2)]]], tag + ": the corners count each tail beside the half of the bell's count");
    P(g.flags.every((f) => Math.abs(byT.get(f[0]).m) > 2 && f[1].startsWith(f[0])), tag + ": only names past two are named");
    const flagSaid = (f) => { const x = byT.get(f[0]), full = rarityFull(x), off = x.a > g.lim, times = sgn1(x.m) + "\u00d7", how = off || full === null ? times : chipOf(full, x); return [f[0], f[0] + " " + (off ? times : pctT(x.chg)), f[0] + " " + pctT(x.chg) + " " + how]; }, wrong = g.flags.filter((f) => !flagSaid(f).includes(f[1]));
    P(wrong.length === 0, tag + ": with the day's change and how often: " + wrong.map((f) => f[1] + " is not " + flagSaid(f)[2]).join(" | "));
    for (const s of [1, -1]) { const far = M0.all.filter((x) => x.m * s > 2).sort(byA)[0]; P(g.flags.some((f) => f[0] === far.t), tag + ": the furthest " + (s > 0 ? "riser" : "faller") + " is named (" + far.t + ")"); }
    P(g.flags.every((f, i) => f[2] >= -0.6 && f[4] <= g.box[0] + 0.6 && g.flags.every((k, j) => j <= i || f[2] >= k[4] - 0.5 || k[2] >= f[4] - 0.5 || f[3] >= k[5] - 2.5 || k[3] >= f[5] - 2.5)), tag + ": no name stands on another or leaves the picture");
    if (w === 1440) {
      const px = (id) => page.evaluate((q) => { const f = window.__field.geo, l = f.lights.find((k) => k.id === q), cv = document.querySelector("#mvField canvas"), k = cv.width / f.W, d = cv.getContext("2d").getImageData(Math.round(l.x * k), Math.round((f.base - l.y) * k), 1, 1).data; return [d[0], d[1], d[2], d[3]]; }, id);
      const lone = (s) => M0.all.filter((x) => x.m * s > 1.2 && !x.event).sort((a, b) => a.a - b.a)[0].t, up = lone(1), down = lone(-1), u = await px(up), d = await px(down);
      P(u[1] > u[0] + 30 && d[0] > d[1] + 30, "a riser's light is green and a faller's red: " + u + " / " + d);
      await press(page, "mvDir", 1);
      const du = await px(up), dd = await px(down);
      P(du[3] > 0.8 * u[3] && dd[3] < 0.4 * d[3], "a filter leaves the names it lets through and dims the rest: " + [du[3], u[3], dd[3], d[3]]);
      P(await page.evaluate(() => Array.from(document.querySelectorAll(".mv-flag"), (e) => e.textContent).every((q) => q.includes("+"))), "and names only those it lets through");
      P((await txt(page, "mvCount")) === day.up + " of " + day.n + " names lit", "the header counts them: " + await txt(page, "mvCount"));
      same((await page.evaluate(() => Array.from(document.querySelectorAll(".mv-tail-n"), (e) => e.textContent))), [String(day.under), String(day.over)], "the corners still count the day, not the filter");
      const dim = await page.evaluate((q) => { const f = window.__field.geo, l = f.lights.filter((k) => k.q.lit === false && k.q.z < -2.2).sort((a, b) => a.q.z - b.q.z)[0], b = document.getElementById("mvField").getBoundingClientRect(); return [b.left + l.x, b.top + f.base - l.y]; });
      await page.mouse.move(dim[0], dim[1]);
      P(await page.evaluate(() => window.__field.at) === null, "a dimmed light is not read");
      await press(page, "mvDir", 0);
      const at = await page.evaluate((q) => { const f = window.__field.geo, l = f.lights.find((k) => k.id === q), b = document.getElementById("mvField").getBoundingClientRect(); return [b.left + l.x, b.top + f.base - l.y]; }, up);
      await page.mouse.move(at[0] + 1, at[1] + 1);
      const x = byT.get(up), full = rarityFull(x);
      P((await txt(page, "mvHeroM")) === up + " \u25b2 " + pctT(x.chg) + " \u00b7 " + sgn1(x.m) + " implied days" + (full ? " \u00b7 " + chipOf(full, x) + " sessions" : ""), "a pointer reads the light under it: " + await txt(page, "mvHeroM"));
      await page.mouse.click(at[0] + 1, at[1] + 1);
      P((await readCard(page, up)).t === up, "and a click reads its card");
      await page.mouse.move(700, 4);
      P(/^a light a name/.test(await txt(page, "mvHeroM")), "leaving it brings the legend back");
      await page.focus("#mvField");
      const order = M0.all.slice().sort((a, b) => a.m - b.m || (a.t < b.t ? -1 : 1)).map((q) => q.t), where = () => page.evaluate(() => window.__field.at);
      await page.keyboard.press("End");
      same(await where(), order[order.length - 1], "End goes to the furthest riser");
      await page.keyboard.press("ArrowLeft");
      same(await where(), order[order.length - 2], "ArrowLeft to the name before it");
      await page.keyboard.press("PageDown");
      same(await where(), order[order.length - 12], "Page Down ten names back");
      await page.keyboard.press("Home");
      same(await where(), order[0], "Home to the furthest faller");
      P((await txt(page, "mvFieldSaid")).startsWith(order[0] + " \u25bc"), "and the place is said aloud");
      await page.keyboard.press("Enter");
      P((await readCard(page, order[0])).t === order[0], "Enter reads the name");
      await page.keyboard.press("Escape");
      P(await where() === null, "Escape lets go");
    }
    P(errors.length === 0, tag + ": no page error " + errors.join(" | "));
    await ctx.close();
  }
}

async function scalesBlock(browser, js, P, same) {
  const { ctx, page, errors, cardHits } = await mount(browser, 1440, 820, { js, hash: "#view=scales" });
  same(await pressed(page, "mvView"), 1, "the address opens the second picture");
  const d = await dots(page), px = (z) => d.l + ((Math.max(-d.xmax, Math.min(d.xmax, z)) + d.xmax) / (2 * d.xmax)) * d.w, py = (a) => d.t + (1 - Math.max(0, Math.min(d.ymax, a)) / d.ymax) * d.h;
  P(d.l === 56 && d.t === 14 && Math.abs(d.w - (d.plotW - 72)) < 1e-6 && Math.abs(d.h - (d.plotH - 48)) < 1e-6, "the plot is its box less the margins");
  P(d.xmax === M0.xmax && d.ymax === M0.ymax, "the axes run to the 99.5th percentile: " + [d.xmax, d.ymax, M0.xmax, M0.ymax]);
  same([...new Set(d.pts.map((p) => p.t))].sort(), M0.plotted.map((x) => x.t).sort(), "every name with a typical and an implied day is drawn once, and no other");
  const off = { place: 0, radius: 0, shape: 0, area: 0, ring: 0, centre: 0 };
  for (const x of M0.plotted) {
    const p = d.pts.find((q) => q.t === x.t), dir = x.m > 0 ? "up" : x.m < 0 ? "dn" : "fl", pin = PIN.includes(x.t), ring = d.rings.find((q) => q.t === x.t);
    if (!p) { off.place++; continue; }
    if (Math.abs(p.x - px(x.z)) > 0.01 || Math.abs(p.y - py(x.a)) > 0.01) off.place++;
    if (Math.abs(p.cx - p.x) > 0.6) off.centre++;
    if (!p.cls.split(" ").includes(dir)) off.shape++;
    if (pin) { if (p.bw < 8.9 || p.bw > 10.6) off.radius++; continue; }
    const r = x.cap > 0 ? Math.max(2.5, 14 * Math.sqrt(x.cap / M0.capMax)) : 2.5, n = (p.d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) || []).map(Number);
    if (Math.abs(p.r - r) > 0.001) off.radius++;
    if (dir !== "fl") { const a = Math.abs(n[0] * (n[3] - n[5]) + n[2] * (n[5] - n[1]) + n[4] * (n[1] - n[3])) / 2; if (Math.abs(a - Math.PI * r * r) > 0.01 * Math.PI * r * r + 1e-6) off.area++; if (dir === "up" ? !(n[1] < 0) : !(n[1] > 0)) off.shape++; }
    if (x.event ? !ring || ring.r <= p.r : !!ring) off.ring++;
  }
  same(off, { place: 0, radius: 0, shape: 0, area: 0, ring: 0, centre: 0 }, "each dot stands at its typical and implied days, sized by market value, shaped by direction, ringed for a report");
  const edge = d.pts.find((p) => p.t === "EDGE");
  P(Math.abs(edge.x - (d.l + d.w)) < 0.01 && Math.abs(edge.y - d.t) < 0.01, "a name past the axes stands at their edge");
  same(d.pts.filter((p) => p.cls.includes("pin")).map((p) => p.t).sort(), [...PIN].sort(), "SPY and QQQ are the squares");
  P(d.pts.every((p) => (p.tab !== null) === (p.role === "button") && (p.tab === null) === (p.hidden === "true")) && d.pts.filter((p) => p.tab !== null).length <= 64, "a dot is a button or is hidden from the tree, and sixty take part");
  same(d.refs.sort(), [...[-3, -2, 2, 3].filter((v) => Math.abs(v) < d.xmax).map((v) => "x" + v), "y1"].sort(), "the marks are at 2 and 3 typical days and 1 implied");
  P(d.shapes === 0, "no boundary is drawn");
  P(d.labels.some((l) => l.t === "SPY" && l.text === "SPY " + pctT(M0.plotted.find((x) => x.t === "SPY").chg)) && d.labels.filter((l) => l.sel).length === 1, "a square carries its change and the chosen name its label");
  P((await txt(page, "mvCount")) === M0.plotted.length + " of " + M0.plotted.length + " shown", "the header counts the dots");
  const foot = await txt(page, "mvFnote"), noDay = M0.all.length - M0.plotted.length, past = M0.plotted.filter((x) => Math.abs(x.z) > d.xmax || x.a > d.ymax).length;
  P(foot.includes(noDay + (noDay === 1 ? " name has" : " names have") + " no typical day and " + (noDay === 1 ? "is" : "are") + " listed only.") && past > 0 && foot.includes(past + (past === 1 ? " name is" : " names are") + " beyond the axis"), "the foot counts the names it cannot draw and those past the axes: " + foot);
  await press(page, "mvDir", 1);
  same((await page.evaluate(() => Array.from(document.querySelectorAll(".pt.off"), (e) => e.dataset.t))).sort(), M0.plotted.filter((x) => !(x.m > 0) && !PIN.includes(x.t)).map((x) => x.t).sort(), "a filter fades the others and keeps the squares");
  P((await txt(page, "mvCount")) === M0.plotted.filter((x) => x.m > 0).length + " of " + M0.plotted.length + " shown", "and counts what is left");
  await page.click("#mvClear");
  await settle(page);
  await page.focus('#mvSvg .hit[tabindex="0"]');
  const here = () => page.evaluate(() => { const e = document.activeElement, p = e.querySelector ? e.querySelector(".pt") : null; return { t: e.dataset ? e.dataset.t : null, x: p ? +p.dataset.x : null, sel: (document.querySelector(".pt[data-sel]") || { dataset: {} }).dataset.t }; });
  const a = await here(), asked = Object.keys(cardHits).length;
  await page.keyboard.press("ArrowLeft");
  const b = await here();
  P(b.t !== a.t && b.x < a.x && b.sel === b.t, "ArrowLeft goes to a dot on the left and reads it");
  await page.keyboard.press("ArrowRight");
  const c = await here();
  P(c.x > b.x, "ArrowRight back to the right");
  for (const k of ["ArrowLeft", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(k);
  await page.waitForTimeout(700);
  P(Object.keys(cardHits).length <= asked + 1, "five quick steps ask for one more card, not five: " + Object.keys(cardHits).join());
  const last = await here();
  await Promise.all([page.waitForURL("**/flows/ticker/?t=*"), page.keyboard.press("Enter")]);
  P(new URL(page.url()).searchParams.get("t") === last.t && errors.length === 0, "Enter opens the name's page: " + errors.join(" | "));
  await ctx.close();
  const bare = await mount(browser, 1440, 820, { js, hash: "#view=scales", body: FX.universe(LIST, { noCap: true }) });
  P((await dots(bare.page)).pts.filter((p) => !p.cls.includes("pin")).every((p) => p.r === 2.5) && (await txt(bare.page, "mvFnote")).includes("No market cap is published"), "with no market value every dot is the smallest, and the foot says so");
  await bare.ctx.close();
}

async function listBlock(browser, js, P, same) {
  {
    const { ctx, page } = await mount(browser, 1440, 820, { js, now: NOW });
    const rows = await listRows(page);
    same(rows.map((r) => r.t), ranked.slice(0, rows.length).map((x) => x.t), "the list is the names with no report near, furthest first");
    P(rows.length >= 6 && (await txt(page, "mvNowNote")) === "Showing " + rows.length + " of " + ranked.length + "All " + ranked.length, "it counts what it shows: " + await txt(page, "mvNowNote"));
    for (const r of rows) {
      const x = ranked.find((y) => y.t === r.t), full = rarityFull(x);
      P(r.m === sgn1(x.m) && r.chg === pctT(x.chg) && r.td === (x.z === null ? DASH : sgn1(x.z)), r.t + " prints its implied days, its change and its typical days: " + [r.m, r.chg, r.td]);
      P(r.tone === (x.m > 0 ? "up" : x.m < 0 ? "down" : null), r.t + " takes its colour from its sign");
      P(r.how === chipOf(full, x) && (full === null ? r.why.length > 0 : r.why === full) && (full === null || r.label.includes(full)), r.t + " says how often in the leaf's own words: " + r.how);
    }
    P(rows.some((r) => r.t === "BIGUP" && r.chg === "+9.4%") || rows.every((r) => r.t !== "BIGUP"), "a stored 940 is 9.4%, not 940%");
    const marks = await page.evaluate(() => Array.from(document.querySelectorAll("#mvNow .lx-tb .lx-tr"), (r) => { const c = r.querySelector('[data-k="z"]'); return [r.querySelector(".lx-tk").textContent, c ? c.title : null, r.querySelector('[data-k="sp"] svg path') !== null]; }));
    P(marks.every(([t, title]) => { const x = ranked.find((y) => y.t === t); return title === "Moved " + x.a.toFixed(1) + " of its one-day implied move"; }), "the bracket is one implied day of the name: " + marks[0][1]);
    await page.waitForFunction(() => document.querySelectorAll('#mvNow [data-k="sp"] svg path').length > 0, null, { timeout: 4000 }).catch(() => {});
    const path = await page.evaluate(() => { const p = Array.from(document.querySelectorAll('#mvNow [data-k="sp"] svg path')).map((e) => (e.getAttribute("d").match(/-?\d+(?:\.\d+)?/g) || []).map(Number)).find((n) => n.length > 40); return p ? [p[1], p[p.length - 1], p.length] : null; });
    P(path && path[0] > path[1] && path[2] >= 84, "the path is the latest 42 closes, which rise in this fixture, not the falling ones before them: " + JSON.stringify(path));
    await pickRow(page, rows[1].t);
    P((await readCard(page, rows[1].t)).t === rows[1].t && (await listRows(page)).find((r) => r.on).t === rows[1].t, "a row reads its card and stays marked");
    same(await page.evaluate(() => window.__field.at), null, "and the picture lets go of it");
    await page.click("#mvNowNote .ui-more");
    await settle(page);
    const all = await listRows(page, "#mvEvery");
    same(all.map((r) => r.t), ranked.map((x) => x.t), "All opens every name of the list, in its order");
    P(all.every((r) => r.sec === (ranked.find((x) => x.t === r.t).sector || "No sector")) && (await page.locator("#mvEveryT").innerText()) === "Largest moves, " + ranked.length, "with the sector, and says how many");
    await pickRow(page, ranked[2].t, "#mvEvery");
    P((await readCard(page, ranked[2].t)).t === ranked[2].t && await page.locator("#mvEvery").count() === 0, "a name chosen there closes it and is read");
    await press(page, "mvEarn", 1);
    const near = await listRows(page);
    same(near.map((r) => r.t), apart.slice(0, near.length).map((x) => x.t), "names with a report near are ranked in a list of their own");
    P(near.every((r) => r.ev === nearSaid(apart.find((x) => x.t === r.t))), "each says where its report stands: " + near.slice(0, 4).map((r) => r.t + " " + r.ev).join(" | "));
    same([await txt(page, "mvNowH"), near.length > 3], ["Around a report", true], "under a heading of their own");
    await page.click("#mvNowNote .ui-more");
    await settle(page);
    const every = await listRows(page, "#mvEvery");
    same(every.filter((r) => ["SAMEDAY", "REACT0", "REACT1", "FWDUN", "FWDST"].includes(r.t)).map((r) => [r.t, r.ev]).sort(), [["FWDST", "in 1 session"], ["FWDUN", "in 1 session"], ["REACT0", "reaction day"], ["REACT1", "day after"], ["SAMEDAY", "time unstated"]], "a report on the session with no stated time is not called a reaction");
    await page.keyboard.press("Escape");
    await press(page, "mvDir", 2);
    same((await listRows(page)).map((r) => r.t), apart.filter((x) => x.m < 0).slice(0, (await listRows(page)).length).map((x) => x.t), "the direction holds there too");
    const quiet = [...new Set(M0.all.map((x) => x.sector).filter(Boolean))].find((s) => !M0.all.some((x) => x.event && x.sector === s && x.m < 0));
    P(quiet !== undefined, "the fixture has a sector with no falling name near a report");
    await page.selectOption("#mvSector", quiet);
    await settle(page);
    P((await txt(page, "mvEmpty")) === "No name matches that reports within " + HORIZON_SESSIONS + " sessions." && await page.locator("#mvNow").isHidden(), "an empty list says why: " + await txt(page, "mvEmpty"));
    await page.click("#mvClear");
    await settle(page);
    same([(await listRows(page)).map((r) => r.t), await txt(page, "mvNowH"), await page.locator("#mvClear").isHidden()], [ranked.slice(0, rows.length).map((x) => x.t), "Largest moves", true], "Clear brings the first list back and goes");
    await press(page, "mvDir", 1);
    same((await listRows(page)).map((r) => r.t), ranked.filter((x) => x.m > 0).slice(0, rows.length).map((x) => x.t), "Up lists risers");
    await press(page, "mvDir", 2);
    same((await listRows(page)).map((r) => r.t), ranked.filter((x) => x.m < 0).slice(0, rows.length).map((x) => x.t), "Down lists fallers");
    await press(page, "mvDir", 0);
    await page.selectOption("#mvSector", "Financials");
    await settle(page);
    same((await listRows(page)).map((r) => r.t), ranked.filter((x) => x.sector === "Financials").slice(0, rows.length).map((x) => x.t), "a sector lists its own");
    await ctx.close();
  }
  {
    const list = [["NOSIG", 0.03, 0.05, null, "Technology", 1e10, null, null, null], ["UNDER", 0.015, 0.05, null, "Technology", 1e10, 0.01, 9, 2], ["NOCNT", 0.03, 0.05, null, "Technology", 1e10, 0.01, null, null], ["NOMOV", -1, 0.05, null, "Technology", 1e10, 0.01, 9, 2], ["HASCT", 0.035, 0.05, null, "Technology", 1e10, 0.01, 5, 2]];
    const short = { NOSIG: DASH + " no typical day", UNDER: DASH + " under 2x", NOCNT: DASH + " no count", NOMOV: DASH + " no move", HASCT: "1 in 126" }, long = { NOSIG: "No typical day is published for this name.", UNDER: "No count is kept below 2 typical days.", NOCNT: "The count of days beyond that is not published.", NOMOV: "No usable move is published for this name." };
    for (const [w, h, extra] of VIEWPORTS) {
      const { ctx, page } = await mount(browser, w, h, { js, context: extra, body: FX.universe(list) });
      const rows = await listRows(page);
      same(rows.map((r) => r.t).sort(), Object.keys(short).sort(), w + ": the five names of the dash fixture are listed");
      if (w >= 900) P(rows.every((r) => r.how === short[r.t] && (r.t === "HASCT" || r.why === long[r.t])), w + ": a dash carries its reason beside it and the sentence behind it: " + rows.map((r) => r.how).join(" | "));
      P(rows.every((r) => r.t === "HASCT" || r.label.includes(long[r.t])), w + ": and the row says it aloud");
      P((await cut(page)).length === 0, w + ": no reason is cut: " + (await cut(page)).slice(0, 3).join(" | "));
      if (w >= 900) { await pickRow(page, "NOSIG"); const r = await readCard(page, "NOSIG"); same([r.kv["Typical day"], r.days[1]], [DASH + " none", DASH + " no typical day"], w + ": the card says the same"); }
      await ctx.close();
    }
  }
}

async function cardBlock(browser, js, P, same) {
  {
    const { ctx, page, asked, cardHits } = await mount(browser, 1440, 820, { js });
    const x = ranked[0], r = await rail(page), full = rarityFull(x), iday = x.iv / SQRT252;
    same([r.t, r.big, r.open], [x.t, pctT(x.chg), "/flows/ticker/?t=" + x.t], "the furthest name is read first, with its change and the way to its page");
    same(r.days, [sgn1(x.m) + " implied days", x.z === null ? DASH + " no typical day" : sgn1(x.z) + " typical days"], "in implied and typical days");
    same([r.kv["Implied day"], r.kv["Typical day"], r.kv.Agreement, r.kv["IV percentile"], r.kv["Dealer \u03b3 book"], r.kv["Latest flow"]], [typPct(iday), x.sig === null ? DASH + " none" : typPct(x.sig), "64 of 100", "42", "Long", "+$12.5M"], "its context, with units");
    P(!("IV rank" in r.kv), "the percentile is not called a rank");
    P(r.say === (full ? full[0].toUpperCase() + full.slice(1) + "." : r.say), "how often is the leaf's own sentence");
    const cs = FX.CARD(x.t).panels.scoreOverlay.rows.map((q) => q.close), prev = cs[cs.length - 2];
    P(r.n === 30 && r.drawn === 30, "the year draws every close the card holds: " + r.n + ", " + r.drawn);
    P(r.year.endsWith("; options priced the last day from " + (prev * (1 - iday)).toFixed(2) + " to " + (prev * (1 + iday)).toFixed(2) + "."), "with the day options priced round the close before: " + r.year);
    const g = SIG.sigRun(DEC).items.find((i) => i.t === x.t);
    P(r.sig.startsWith(g.state === "tested" ? (g.flag ? SIG.SIG_FLAGGED_LINE : SIG.SIG_PLAIN_LINE) : SIG.SIG_REASONS[g.state]), "and the test's own sentence: " + r.sig);
    P(cardHits[x.t] === 1 && asked.indexOf("/api/flows/card?t=" + x.t) > asked.findIndex((a) => a.startsWith("/api/flows/universe")), "the card is asked for once, after the universe");
    await press(page, "mvEarn", 1);
    const ev = apart.find((q) => nearSaid(q).startsWith("in ")), un = apart.find((q) => nearSaid(q) === "time unstated");
    await page.click("#mvNowNote .ui-more");
    await settle(page);
    await pickRow(page, ev.t, "#mvEvery");
    let q = await readCard(page, ev.t);
    P(q.tag === "Earnings in " + ev.ed + (ev.ed === 1 ? " session" : " sessions") && q.note === M.APART && q.sig === horizonWords(HORIZON_SESSIONS).untested, "a name with a report ahead says so, and is not tested: " + [q.tag, q.sig].join(" | "));
    await page.click("#mvNowNote .ui-more");
    await settle(page);
    await pickRow(page, un.t, "#mvEvery");
    q = await readCard(page, un.t);
    P(q.tag === "Report time not stated" && q.note === "Report time not stated: event not separated." && !/Reaction session/.test(q.text), "a report whose time is not stated says that, not that it reacted: " + q.tag);
    await ctx.close();
  }
  {
    const { ctx, page } = await mount(browser, 1440, 820, { js, cardDay: "2026-10-14" });
    P(!/options priced/.test((await rail(page)).year), "a card of another day draws no band for this one: " + (await rail(page)).year);
    await ctx.close();
  }
  {
    const { ctx, page, asked } = await mount(browser, 1440, 820, { js, cardFail: "*" });
    P(/could not be read \(HTTP 500\)/.test((await rail(page)).wait) && /The move above is unaffected\./.test((await rail(page)).wait), "a card that fails says so: " + (await rail(page)).wait);
    await page.click("#mvRetry");
    await page.waitForFunction(() => document.querySelector(".mv-year svg"), null, { timeout: 4000 }).catch(() => {});
    P((await rail(page)).n === 30 && asked.filter((a) => a.startsWith("/api/flows/card")).length === 2, "and Retry reads it");
    await ctx.close();
  }
  for (const [t, want, wait] of [["NOCARD", ["no card", "no card", "no card", "no card"], "NOCARD has no Flows card, so no closes or context are shown."], ["BARECARD", ["not ranked", "not published", "not published", "not ranked"], null]]) {
    const { ctx, page } = await mount(browser, 1440, 820, { js, body: FX.universe([...FX.names(30), [t, 0.6, 0.3, 60, "Energy", 1e11, 0.02, 9, 1]]) }), r = await rail(page);
    same([r.t, r.wait, ["Agreement", "IV percentile", "Dealer \u03b3 book", "Latest flow"].map((k) => r.kv[k])], [t, wait, want.map((q) => DASH + " " + q)], "EACH DASH SAYS WHY: " + t);
    P((await cut(page)).length === 0, "and none is cut: " + (await cut(page)).join(" | "));
    await ctx.close();
  }
  {
    const list = [];
    for (let i = 0; i < 40; i++) list.push(["Q" + String(i).padStart(2, "0"), 0.001, 0.3, 60, "Utilities", 1e10, 0.01, 5, 1]);
    for (let i = 0; i < 6; i++) list.push(["FLAG" + i, 0.035 + i * 0.001, 0.3, 60, "Technology", 2e10, 0.01, 0, 0]);
    list.push(["NEAR", 0.06, 0.3, 60, "Technology", 1e10, 0.01, 9, 4], ["EVT", 0.05, 0.3, 5, "Technology", 1e10, 0.01, 0, 0], ["NOSC", 0.05, 0.3, 60, "Technology", 1e10, null, null, null]);
    const want = SIG.sigRun(FX.decoded(FX.universe(list))), item = (t) => want.items.find((i) => i.t === t);
    P(want.flagged === 6 && want.m === 47 && want.tested === 7, "the scenario has six that stand out of seven tested among 47 counted");
    const { ctx, page } = await mount(browser, 1440, 820, { js, body: FX.universe(list) });
    P((await txt(page, "mvFnote")).endsWith("Corrected for 47 names, 6 of 7 large moves stand out."), "the foot counts them: " + await txt(page, "mvFnote"));
    const sig = async (t) => { await page.evaluate((x) => { history.replaceState(null, "", "#t=" + x); }, t); await page.reload(); await page.waitForSelector("#mv[data-ready]"); await page.waitForFunction((x) => document.getElementById("mvCardT").textContent === x, t, { timeout: 5000 }).catch(() => {}); return (await rail(page)).sig; };
    const p = (t) => " p " + item(t).p.toFixed(3) + ", adjusted " + item(t).adj.toFixed(3) + ".";
    same([await sig("FLAG5"), await sig("NEAR"), await sig("Q00"), await sig("NOSC")], [SIG.SIG_FLAGGED_LINE + p("FLAG5"), SIG.SIG_PLAIN_LINE + p("NEAR"), SIG.SIG_REASONS.below, SIG.SIG_REASONS.noscale], "each name gets its own sentence, and p only where it was tested");
    same(await sig("EVT"), horizonWords(HORIZON_SESSIONS).untested, "a name with a report near is refused with its reason");
    await ctx.close();
    const none = await mount(browser, 1440, 820, { js, body: FX.universe(list, { hz: null }), hash: "#t=FLAG5" }), foot = await txt(none.page, "mvFnote");
    P(foot.includes(SIG.SIG_FOOT_NONE) && foot.includes("Earnings are not separated: this payload does not state the earnings window."), "WITH NO WINDOW STATED nothing is tested and the foot says why: " + foot);
    P((await rail(none.page)).sig === "Earnings are not separated, so no test.", "and so does the card");
    await press(none.page, "mvEarn", 1);
    same((await listRows(none.page)).length, 0, "and no name is set apart");
    await none.ctx.close();
    const wide = await mount(browser, 1440, 820, { js, body: FX.universe(FX.names(), { hz: 30 }) });
    await wide.page.click("#mvInfoBtn");
    P((await txt(wide.page, "mvInfoB")).includes("within 30 sessions") && /within 30 sessions/.test(await txt(wide.page, "mvHeroM")), "the window is the payload's own");
    await wide.ctx.close();
  }
}

async function stateBlock(browser, js, P, same) {
  const seen = (page) => page.evaluate(() => ({ note: document.getElementById("mvNote").getClientRects().length ? document.getElementById("mvNote").innerText.trim() : "", panes: Array.from(document.querySelectorAll("#mv > .ui-mod")).filter((e) => e.getClientRects().length).length, retry: document.querySelector("#mvNote .ui-more") !== null }));
  const pend = await mount(browser, 1440, 820, { js, body: { status: "pending" }, empty: true });
  same(await seen(pend.page), { note: "The universe is not published yet, so there is nothing to draw.", panes: 0, retry: false }, "a universe not yet published says so and draws nothing");
  await pend.ctx.close();
  const down = await mount(browser, 1440, 820, { js, status: 500, empty: true });
  same(await seen(down.page), { note: "The universe could not be loaded. (HTTP 500) Retry", panes: 0, retry: true }, "a failed read says so and offers Retry");
  down.state.status = 200;
  await down.page.click("#mvNote .ui-more");
  await down.page.waitForFunction(() => document.querySelectorAll("#mvNow .lx-tb .lx-tr").length > 0, null, { timeout: 5000 }).catch(() => {});
  const back = await seen(down.page);
  P(back.panes === 3 && back.note === "" && (await listRows(down.page)).length > 3, "and Retry brings the page: " + JSON.stringify(back));
  await down.ctx.close();
}

async function liveBlock(browser, js, P, same) {
  {
    const { ctx, page } = await mount(browser, 1440, 820, { js, now: NOW });
    await strips(page, { LIVE1: [0.08, 0.4], LIVE2: [-0.03, 0.3], BIGUP: [0.01, 0.4] }, "2026-10-19");
    P((await txt(page, "mvStamp")) === "Live roster, session Oct 19", "a roster of a newer session takes the page: " + await txt(page, "mvStamp"));
    const val = { LIVE1: 0.08 / 0.4, LIVE2: 0.03 / 0.3, BIGUP: 0.01 / 0.4 }, order = Object.keys(val).sort((a, b) => val[b] - val[a]);
    same((await listRows(page)).map((r) => r.t), order, "ranked by its own moves");
    P(/^1 of 3 names moved|^0 of 3 names moved|^[0-3] of 3 names moved/.test(await txt(page, "mvSay")), "and the first line counts it");
    await page.click("#mvFreeze");
    await settle(page);
    const st = await txt(page, "mvStamp");
    P(/Frozen at 17:05 TRT$/.test(st) && (await page.locator("#mvStamp").getAttribute("title")) === M.FROZEN_LINE && (await txt(page, "mvStatus")).includes(M.FROZEN_LINE), "Freeze prints its time in TRT and says the scores are held: " + st);
    same([await page.locator("#mvFreeze").getAttribute("aria-pressed"), await txt(page, "mvFreeze")], ["true", "Resume"], "and offers Resume");
    await strips(page, { LIVE3: [0.2, 0.4], LIVE1: [0.08, 0.4] }, "2026-10-19");
    same((await listRows(page)).map((r) => r.t), order, "a read that arrives while frozen is held");
    await page.click("#mvFreeze");
    await page.mouse.move(700, 4);
    await settle(page);
    P((await listRows(page))[0].t === "LIVE3" && !/Frozen/.test(await txt(page, "mvStamp")), "Resume applies it");
    await page.hover("#mvNow .lx-tb .lx-tr");
    await strips(page, { LIVE4: [0.3, 0.4], LIVE1: [0.08, 0.4] }, "2026-10-19");
    P((await listRows(page))[0].t === "LIVE3" && (await txt(page, "mvNowNote")).startsWith("Order held while you read."), "a pointer in the list holds its order and says so: " + await txt(page, "mvNowNote"));
    await page.mouse.move(700, 4);
    await settle(page);
    P((await listRows(page))[0].t === "LIVE4", "and leaving it lets the read in");
    await ctx.close();
  }
  {
    const { ctx, page } = await mount(browser, 1440, 820, { js, now: NOW });
    const LIVE = { EDGE22: [0.14, 0.2], REACT0: [0.11, 0.3], REACT1: [-0.07, 0.3], BIGUP: [0.09, 0.4], FWDUN: [0.05, 0.3] };
    await strips(page, LIVE, "2026-10-19");
    same((await listRows(page)).map((r) => r.t).sort(), ["BIGUP", "REACT1"], "ONE SESSION AFTER THE NIGHTLY a name that reacted the session before it has aged out");
    await press(page, "mvEarn", 1);
    same((await listRows(page)).map((r) => [r.t, r.ev]).sort(), [["EDGE22", "in 21 sessions"], ["FWDUN", "time unstated"], ["REACT0", "day after"]], "a report 22 sessions out is 21 away, one of the nightly's session is a day old, and one with no stated time says so");
    P(!(await txt(page, "mvFnote")).includes("more than two sessions old"), "with no warning yet");
    await strips(page, LIVE, "2026-10-21");
    same((await listRows(page)).length, 0, "THREE SESSIONS AFTER IT no earnings state is placed");
    P((await txt(page, "mvFnote")).includes("Earnings are not separated: the nightly data is more than two sessions old."), "and the foot says so");
    await ctx.close();
  }
  for (const [label, opts, want] of [["current", {}, [["FWDST", "reaction day"], ["FWDUN", "time unstated"]]], ["older", { noThrough: true }, [["FWDST", "time unstated"], ["FWDUN", "time unstated"]]]]) {
    const { ctx, page } = await mount(browser, 1440, 820, { js, now: NOW, body: FX.universe(FX.names(), opts), hash: "#earn=1" });
    await strips(page, { FWDST: [0.05, 0.3], FWDUN: [0.05, 0.3] }, "2026-10-19");
    same((await listRows(page)).map((r) => [r.t, r.ev]).sort(), want, "ONE SESSION AFTER THE NIGHTLY, a " + label + " payload: a stated time is a reaction day, an unlisted one only where the map says how far it is complete");
    await ctx.close();
  }
}

const signedT = (k) => (k < 0 ? MINUS : k > 0 ? "+" : "") + Math.abs(k / 10).toFixed(1) + "%";
const tenthsOfText = (s) => Math.round(parseFloat(s.replace(MINUS, "-").replace(/[^0-9.+-]/g, "")) * 10);
const PW = (() => {
  const T = 1e12, peerChg = [0.002, 0.005, 0.008, 0.010, 0.012, 0.012, 0.014, 0.016, 0.020, 0.030];
  const rows = [
    ["SPY", 0.0044, 0.16, 90, "Alpha", 40 * T, 0.0065, 14, 3], ["QQQ", 0.011, 0.22, 90, "Alpha", 20 * T, 0.0085, 11, 2],
    ["A1", 0.031, 0.30, 60, "Alpha", 1 * T, 0.01, 12, 2], ...peerChg.map((c, i) => ["AP" + i, c, 0.30, 60, "Alpha", (i + 1) * 1e10, 0.01, 10, 1]),
    ["B1", -0.020, 0.30, 60, "Beta", 1 * T, 0.01, 12, 2], ...Array.from({ length: 9 }, (_, i) => ["BP" + i, 0.001 * (i - 4), 0.30, 60, "Beta", (i + 1) * 1e10, 0.01, 10, 1]),
    ["G1", 0.045, 0.30, 60, "Gamma", 1 * T, 0.01, 12, 2], ...Array.from({ length: 12 }, (_, i) => ["GP" + i, 0.0005 * (i - 6), 0.30, 60, "Gamma", (i + 1) * 1e10, 0.01, 10, 1]),
    ["NOSEC", -0.047, 0.30, 60, null, 5e11, 0.01, 12, 2],
    ["E1", 0.0344, 0.30, 60, "Echo", 1 * T, 0.01, 12, 2], ...[0.001, 0.004, 0.008, 0.011, 0.0126, 0.0126, 0.014, 0.017, 0.02, 0.03].map((c, i) => ["EP" + i, c, 0.30, 60, "Echo", (i + 1) * 1e10, 0.01, 10, 1]),
    ["D1", 0.052, 0.30, 60, "Delta", 1 * T, 0.01, 12, 2], ...Array.from({ length: 10 }, (_, i) => ["DP" + i, 0.001 * (i + 1) - 0.0055, 0.30, 60, "Delta", (i + 1) * 1e10, 0.01, 10, 1]),
  ];
  const body = FX.universe(rows), nulled = new Set(["GP0", "GP5", "GP11"]);
  body.t.forEach((t, i) => { if (nulled.has(t)) body.cols.chg[i] = null; });
  return { body, rows: FX.decoded(body).map((r, i) => (body.cols.chg[i] === null ? { ...r, chg: null } : r)) };
})();
async function partsBlock(browser, js, P, same) {
  for (const [w, h, extra] of VIEWPORTS) {
    const { ctx, page, errors } = await mount(browser, w, h, { context: extra, js, body: PW.body });
    for (const t of ["A1", "E1", "B1", "G1", "NOSEC", "D1", "SPY", "QQQ"]) {
      await page.evaluate((x) => { history.replaceState(null, "", "#t=" + x); }, t);
      await page.reload();
      await page.waitForSelector("#mv[data-ready]");
      if (w < 900) { await page.waitForFunction(() => document.querySelectorAll("#mvNow .lx-tb .lx-tr").length > 0); await page.focus("#mvField"); await page.keyboard.press("Enter"); await page.waitForSelector("#mvCardDlg[open]", { timeout: 4000 }).catch(() => {}); }
      const got = await readCard(page, t), r = M.partsOf(PW.rows, t);
      P(got.t === t, w + ": the card is on " + t + " (" + got.t + ")");
      same(got.parts.map((i) => ({ k: i.k, label: i.label, v: i.v, note: i.note })), r.parts.map((p) => ({ k: p.key, label: p.label, v: signedT(p.tenths), note: p.key === "peers" ? r.peers.n + " peers" : p.key === "name" && r.peers && r.peers.z !== null ? Math.abs(r.peers.z).toFixed(1) + "\u00d7 peer spread" : null })), w + " " + t + ": the printed parts are the leaf's, to the tenth of a percent");
      P(got.why === (r.peers ? null : r.peerWhy) && got.group === "group", w + " " + t + ": the reason peers are missing is " + r.peerWhy + " (" + got.why + ")");
      if (got.parts.length) {
        P(got.parts.reduce((a, i) => a + tenthsOfText(i.v), 0) === tenthsOfText(got.big), w + " " + t + ": the parts add to the move");
        P(got.parts.every((i) => i.title.startsWith(i.label + " ") && i.title.includes(i.v)), w + " " + t + ": each part says itself in full");
      }
      if (t === "A1") same([got.parts.map((i) => i.v), got.parts.map((i) => i.note)], [["+0.4%", "+0.8%", "+1.9%"], [null, "10 peers", "3.2\u00d7 peer spread"]], w + ": the worked example: 0.4, 0.8 and 1.9, and 3.2 peer spreads");
      if (t === "E1") same([got.parts.map((i) => i.v), tenthsOfText(got.big)], [["+0.4%", "+0.9%", "+2.1%"], 34], w + ": the levels are rounded, not the gaps, so the parts add to 3.4");
      if (t === "B1") same(got.parts.map((i) => i.v), ["+0.4%", MINUS + "2.4%"], w + ": nine peers is below ten: the market and the name against it remain");
      if (t === "G1") P(got.why === "9 peers, needs 10." && got.parts.length === 2, w + ": a name with no change is no peer and no zero");
      if (t === "D1") P(r.peers.n === 10 && got.parts.length === 3, w + ": exactly ten is enough");
      if (t === "SPY") P(got.parts.length === 0 && got.why === "A market reference has no peers.", w + ": SPY has no parts");
      if (t === "QQQ") P(got.parts.length === 2 && got.parts[0].k === "market", w + ": QQQ is read against SPY alone");
      const c = await cut(page), f = await fit(page);
      P(c.length === 0 && f.side <= 0 && (w < 900 || f.down <= 0), w + " " + t + ": nothing is cut with its parts: " + c.slice(0, 3).join(" | "));
    }
    P(errors.length === 0, w + ": no page error in the parts block " + errors.join(" | "));
    await ctx.close();
    if (w === 1440) continue;
  }
}

const flat1 = (m) => { const a = Math.round(Math.abs(m) * 10) / 10; return a === 0 ? 0 : m < 0 ? -a : a; };
const shareExp = (b, n) => { const p = Math.round((100 * b) / n); return b > 0 && p === 0 ? "<1%" : p + "%"; };
const namesOf = (n) => n + (n === 1 ? " name" : " names");
const secExpect = (r) => [r.name === M.NO_SECTOR ? "__none" : r.name, r.name, r.median === null ? r.why : r.n === r.total ? namesOf(r.total) : r.n + " of " + namesOf(r.total), r.median === null ? DASH : sgn1(flat1(r.median)), r.median === null ? DASH : r.beyond + " \u00b7 " + shareExp(r.beyond, r.n), r.measured === 0];
const secRead = (page, sel) => page.evaluate((q) => Array.from(document.querySelectorAll(q + " .mv-srow"), (b) => ({ key: b.dataset.sector, name: b.querySelector(".mv-sn b").textContent, sub: b.querySelector(".mv-sn .sub").textContent, median: b.querySelector('[data-k="median"]').textContent, tone: b.querySelector('[data-k="median"]').dataset.tone || null, beyond: b.querySelector('[data-k="beyond"]').textContent, pressed: b.getAttribute("aria-pressed"), disabled: b.disabled, title: b.title, label: b.getAttribute("aria-label"), tab: b.tabIndex, h: b.offsetHeight })), sel);
const secKey = (r) => [r.key, r.name, r.sub, r.median, r.beyond, r.disabled];
const leafSectors = (dec) => M.sectorStats(dec.map((r) => ({ t: r.t, chg: r.chg, iv30p: r.iv, ed: r.ed, rd: r.rd, rdMax: r.rdMax, sector: r.sector })));
const SEC_IV = Math.sqrt(252), SEC_T = 1e12;
const SEC_LIST = [
  ["SPY", 0.004, 0.16, 90, "Line", 40 * SEC_T, 0.0065, 14, 3], ["TB1", 0.01, 0.3, 60, "Tie B", 1e10, 0.01, 10, 1], ["TA1", 0.01, 0.3, 60, "Tie A", 1e10, 0.01, 10, 1],
  ...["L1", "L2", "L3", "L4", "L5", "L6"].map((t) => [t, 0.01, 0.3, 60, "Line", 1e10, 0.01, 10, 1]), ["F1", 0.001, 0.3, 60, "Flat", 1e10, 0.01, 10, 1],
  ["G1", 0.01, null, 60, "Ghost", 1e10, 0.01, 10, 1], ["G2", 0.01, null, 60, "Ghost", 1e10, 0.01, 10, 1], ["S1", 0.01, 0.3, 5, "Soon", 1e10, 0.01, 10, 1], ["S2", 0.01, 0.3, 5, "Soon", 1e10, 0.01, 10, 1],
];
const SEC_STRIPS = { TB1: [1, SEC_IV], TA1: [1, SEC_IV], L1: [2, SEC_IV], L2: [2.01, SEC_IV], L3: [-2, SEC_IV], L4: [-2.01, SEC_IV], L5: [0.4, SEC_IV], L6: [0, SEC_IV], F1: [-0.04, SEC_IV], G1: [0.01, null], G2: [0.02, null], S1: [3, SEC_IV], S2: [0.1, SEC_IV], SPY: [50, SEC_IV] };
const SEC_BIG = [["SPY", 0.004, 0.16, 90, "Funds", 40 * SEC_T, 0.0065, 14, 3], ...Array.from({ length: 30 }, (_, i) => ["Sec" + String(i).padStart(2, "0"), 0.004 * (i - 14), 0.3, 60, "Sector " + String(i).padStart(2, "0"), 1e10, 0.01, 10, 1]).flatMap((a, i) => [a, ["B" + String(i).padStart(2, "0"), 0.003 * (((i * 7) % 11) - 5), 0.3, 60, a[4], 1e10, 0.01, 10, 1]])];

async function sectorsBlock(browser, js, P, same) {
  const want = leafSectors(DEC);
  for (const [w, h, extra] of VIEWPORTS) {
    const phone = w < 900, tag = w + "x" + h, { ctx, page, errors } = await mount(browser, w, h, { context: extra, js });
    await press(page, "mvView", 3);
    same(await params(page), { view: "sectors" }, tag + ": the picture is kept in the address");
    const rows = await secRead(page, "#mvSec");
    same(rows.map(secKey), want.slice(0, rows.length).map(secExpect), tag + ": each row is the leaf's name, count, median and share beyond two");
    P(rows.length === want.length || (await txt(page, "mvSecNote")) === rows.length + " of " + want.length, tag + ": the note counts them: " + await txt(page, "mvSecNote"));
    P(rows.every((r) => r.tone === (r.median.startsWith("+") ? "up" : r.median.startsWith(MINUS) ? "down" : null)), tag + ": a median takes its colour from its sign");
    P(rows.every((r) => r.label.startsWith(r.name + ", ") && r.pressed === "false") && rows.filter((r) => r.tab === 0).length === 1, tag + ": every row is named, none pressed, one in the tab order");
    const drawn = new Map((await page.evaluate(() => window.__strip)).map((q) => [q[0], q]));
    for (const r of rows.filter((q) => !q.disabled)) {
      const q = drawn.get(r.key), own = M0.all.filter((x) => (x.sector || "__none") === r.key && !PIN.includes(x.t)), leaf = want.find((x) => (x.name === M.NO_SECTOR ? "__none" : x.name) === r.key);
      P(q && JSON.stringify(q[1].map((y) => y[0]).sort()) === JSON.stringify(own.map((x) => x.t).sort()) && q[1].every(([t, z]) => Math.abs(z - own.find((x) => x.t === t).m) < 1e-9) && q[2] === leaf.median, tag + ": " + r.name + " draws its own names and its own median");
    }
    const f = await fit(page), c = await cut(page);
    P(f.side <= 0 && (phone || f.down <= 0) && c.length === 0, tag + ": the sectors fit " + JSON.stringify(f) + " " + c.slice(0, 3).join(" | "));
    const first = rows[0], at = '#mvSec .mv-srow[data-sector="' + first.key + '"]';
    await page.click(at);
    await settle(page);
    const lit = M0.all.filter((x) => (x.sector || "__none") === first.key).length, after = await secRead(page, "#mvSec");
    P((await page.locator("#mvSector").inputValue()) === first.key && (await txt(page, "mvCount")) === lit + " of " + M0.all.length + " names lit \u00b7 median " + first.median, tag + ": a press sets the filter and the header reads the sector: " + await txt(page, "mvCount"));
    P(after[0].pressed === "true" && after.slice(1).every((r) => r.pressed === "false"), tag + ": only that row is pressed");
    same(after.map(secKey), rows.map(secKey), tag + ": and every sector is still listed");
    await page.click(at);
    await settle(page);
    same(await page.locator("#mvSector").inputValue(), "", tag + ": a second press clears it");
    await page.focus('#mvSec .mv-srow[tabindex="0"]');
    const where = () => page.evaluate(() => document.activeElement.dataset.sector);
    await page.keyboard.press("ArrowDown");
    const down = await where();
    await page.keyboard.press("End");
    const end = await where();
    await page.keyboard.press("Home");
    same([down, end, await where()], [rows[1].key, rows[rows.length - 1].key, rows[0].key], tag + ": the arrows, End and Home walk the rows");
    await page.keyboard.press("Enter");
    await settle(page);
    same(await page.locator("#mvSector").inputValue(), rows[0].key, tag + ": Enter chooses");
    P(errors.length === 0, tag + ": no page error in the sector block " + errors.join(" | "));
    await ctx.close();
  }
  {
    const { ctx, page } = await mount(browser, 1440, 820, { js, body: FX.universe(SEC_LIST), now: NOW });
    await strips(page, SEC_STRIPS, "2026-10-19");
    await press(page, "mvView", 3);
    const rows = await secRead(page, "#mvSec");
    same(rows.map(secKey), [["Tie A", "Tie A", "1 name", "+1.0", "0 \u00b7 0%", false], ["Tie B", "Tie B", "1 name", "+1.0", "0 \u00b7 0%", false], ["Line", "Line", "6 names", "+0.2", "2 \u00b7 33%", false], ["Flat", "Flat", "1 name", "0.0", "0 \u00b7 0%", false], ["Ghost", "Ghost", M.WHY_NO_IV, DASH, DASH, true], ["Soon", "Soon", M.WHY_ALL_EVENT, DASH, DASH, false]], "hand worked: ties by name, 0 and 0.4 give 0.2, two of six beyond 2 are 33%, -0.04 is a flat 0.0, the dashes with their reasons, SPY left out");
    const line = (await page.evaluate(() => window.__strip)).filter((q) => q[0] === "Line").pop();
    same(line ? line[1].map((q) => q[0]).sort() : null, ["L1", "L2", "L3", "L4", "L5", "L6"], "the row draws the six names it counts, and not SPY, which carries the same sector");
    P(rows[4].title === M.WHY_NO_IV && rows[5].title === M.WHY_ALL_EVENT && rows[4].label === "Ghost, no median. " + M.WHY_NO_IV, "a dash carries its reason, spoken too");
    await page.evaluate(() => document.querySelector('#mvSec .mv-srow[data-sector="Ghost"]').click());
    same(await page.locator("#mvSector").inputValue(), "", "a sector nothing was measured in cannot be chosen");
    await page.click('#mvSec .mv-srow[data-sector="Soon"]');
    await settle(page);
    same(await page.locator("#mvSector").inputValue(), "Soon", "one whose names all report soon can");
    await ctx.close();
  }
  {
    const list = [["SPY", 0.004, 0.16, 90, "Funds", 40 * SEC_T, 0.0065, 14, 3], ...Array.from({ length: 300 }, (_, i) => ["W" + String(i).padStart(3, "0"), i === 0 ? 0.05 : 0.001, 0.3, 60, "Wide", 1e10, 0.01, 10, 1])];
    const { ctx, page } = await mount(browser, 1440, 820, { js, body: FX.universe(list), hash: "#view=sectors" });
    same((await secRead(page, "#mvSec")).map((r) => r.beyond), ["1 \u00b7 <1%"], "one of 300 is under 1%, not 0%");
    await ctx.close();
  }
  for (const [w, h, extra] of [VIEWPORTS[1], VIEWPORTS[2]]) {
    const phone = w < 900, tag = "30 sectors at " + w, all = leafSectors(FX.decoded(FX.universe(SEC_BIG))), { ctx, page } = await mount(browser, w, h, { context: extra, js, body: FX.universe(SEC_BIG), hash: "#view=sectors" });
    const rows = await secRead(page, "#mvSec"), f = await fit(page);
    same(rows.map(secKey), all.slice(0, rows.length).map(secExpect), tag + ": the largest medians first");
    P(phone ? rows.length === 30 && rows.every((r) => r.h >= 44) : rows.length < 30 && rows.length >= 6 && f.down <= 0, tag + ": a phone lists them all, a screen as many as fit (" + rows.length + ")");
    if (!phone) {
      P((await txt(page, "mvSecNote")) === rows.length + " of 30", tag + ": and counts them");
      await page.click("#mvSecMore", { timeout: 3000 });
      await settle(page);
      same((await secRead(page, "#mvSecG")).map(secKey), all.map(secExpect), tag + ": Show all lists every one");
      same([await txt(page, "mvSecT"), await txt(page, "mvSecP")], ["Sectors, 30", [M.SECTORS_LINE, M.MEDIAN_NOTE, M.BEYOND_NOTE, M.SHARE_NOTE, M.LEFT_OUT_NOTE, M.PINS_NOTE].join(" ")], tag + ": and says how to read them");
      P((await fit(page)).dialog, tag + ": inside the screen");
      await page.click('#mvSecG .mv-srow:nth-child(3)');
      await settle(page);
      P((await page.locator("#mvSector").inputValue()) === all[2].name && await page.evaluate(() => !document.querySelector("dialog[open]")), tag + ": a sector chosen there closes it");
    }
    await ctx.close();
  }
}

async function hashBlock(browser, js, P, same) {
  const riser = apart.find((x) => x.m > 0 && x.z !== null), passes = (f, x) => !(f.dir === "up" && !(x.m > 0)) && !(f.dir === "down" && !(x.m < 0)) && !(f.earn && x.event !== true) && !(f.sector && (x.sector || "__none") !== f.sector);
  const pick = (f) => { const k = M0.all.filter((x) => passes(f, x)), now = k.filter((x) => !x.event).sort(byA), ap = k.filter((x) => x.event).sort(byA); return [...(f.earn ? ap : now), ...(f.earn ? [] : ap)].find((x) => x.z !== null) || k[0] || null; };
  const lit = (f) => { const n = M0.all.filter((x) => passes(f, x)).length; return Object.keys(f).length ? n + " of " + M0.all.length + " names lit" : M0.all.length + " names"; };
  const read = async (page) => ({ dir: await pressed(page, "mvDir"), earn: await pressed(page, "mvEarn"), view: await pressed(page, "mvView"), sector: await page.locator("#mvSector").inputValue(), count: (await txt(page, "mvCount")).split(" \u00b7 ")[0], clear: await page.locator("#mvClear").isVisible() });
  const idle = { dir: 0, earn: 0, view: 0, sector: "", count: lit({}), clear: false };
  {
    const { ctx, page, errors } = await mount(browser, 1440, 820, { js }), len = await page.evaluate(() => history.length);
    same(await params(page), {}, "a fresh page has nothing in its address");
    await pickRow(page, ranked[1].t);
    same(await params(page), { t: ranked[1].t }, "a name picked is written alone");
    let cur = ranked[1];
    const follow = (f) => { if (!passes(f, cur)) cur = pick(f); return cur.t; };
    await press(page, "mvDir", 1);
    same(await params(page), { t: follow({ dir: "up" }), dir: "up" }, "Up keeps a riser and moves off a faller");
    await press(page, "mvEarn", 1);
    same(await params(page), { t: follow({ dir: "up", earn: true }), dir: "up", earn: "1" }, "Report near moves to a name that has one");
    await page.selectOption("#mvSector", "Financials");
    await settle(page);
    same(await params(page), { t: follow({ dir: "up", earn: true, sector: "Financials" }), dir: "up", earn: "1", sector: "Financials" }, "each filter stands beside the name, which passes them all");
    await page.click("#mvClear");
    await settle(page);
    same(await params(page), { t: cur.t }, "Clear takes the filters and leaves the name");
    await press(page, "mvView", 1);
    same(await params(page), { t: cur.t, view: "scales" }, "the picture is written too");
    P(await page.evaluate(() => history.length) === len && errors.length === 0, "none of it adds to the history: " + errors.join("; "));
    await ctx.close();
  }
  {
    const wrong = ranked[0].m > 0 ? "down" : "up", want = pick({ dir: wrong }), { ctx, page, errors } = await mount(browser, 1440, 820, { js });
    same((await rail(page)).t, ranked[0].t, "the page opens on its furthest name");
    await press(page, "mvDir", wrong === "up" ? 1 : 2);
    const row = (await listRows(page)).find((r) => r.on);
    same([(await rail(page)).t, row && row.t, await page.evaluate(() => location.hash)], [want.t, want.t, "#dir=" + wrong], "a filter that hides it moves the card and the marked row to the first name it allows, unpinned");
    await page.click("#mvClear");
    await settle(page);
    P((await rail(page)).t === want.t && errors.length === 0, "Clear keeps the new name");
    await ctx.close();
  }
  {
    const want = pick({ sector: "Energy" }), top = ranked.filter((x) => x.sector === "Energy")[0], { ctx, page } = await mount(browser, 1440, 820, { js });
    P(top.z === null && want.t !== top.t, "the fixture's furthest Energy name has no typical day");
    await page.selectOption("#mvSector", "Energy");
    await settle(page);
    same((await rail(page)).t, want.t, "so the card passes over it");
    await ctx.close();
  }
  {
    const faller = ranked.find((x) => x.m < 0), first = pick({ dir: "up" }), { ctx, page } = await mount(browser, 1440, 820, { js });
    await pickRow(page, faller.t);
    await press(page, "mvDir", 1);
    same([await params(page), (await rail(page)).t], [{ t: first.t, dir: "up" }, first.t], "a pinned faller under Up gives way in the address and on the card");
    await ctx.close();
  }
  {
    const f = { dir: "up", earn: true }, { ctx, page, errors } = await mount(browser, 1440, 820, { js, hash: "#dir=up&earn=1&view=scales&t=" + riser.t }), want = { ...idle, dir: 1, earn: 1, view: 1, count: M0.plotted.filter((x) => passes(f, x)).length + " of " + M0.plotted.length + " shown", clear: true };
    same([await read(page), (await rail(page)).t], [want, riser.t], "an address opens its picture, its filters and its name");
    await page.goto("https://example.test/flows/ticker/?t=" + riser.t);
    await page.goBack();
    await page.waitForSelector("#mv[data-ready]", { timeout: 15000 });
    await settle(page);
    same([await read(page), (await rail(page)).t], [want, riser.t], "and Back brings them all");
    P(errors.length === 0, "no page error: " + errors.join("; "));
    await ctx.close();
  }
  for (const [hash, want, why] of [["#dir=sideways&earn=yes&sector=Nonexistent&view=chart&t=ZZZZ", ranked[0].t, "values the page does not know leave everything as it was"], ["#t=" + ranked[2].t.toLowerCase(), ranked[2].t, "a name in lower case is found"]]) {
    const { ctx, page, errors } = await mount(browser, 1440, 820, { js, hash });
    same([await read(page), (await rail(page)).t, errors], [idle, want, []], why);
    await ctx.close();
  }
  {
    const { ctx, page } = await mount(browser, 1440, 820, { js, hash: "#x=1&dir=up" });
    await press(page, "mvDir", 2);
    same(await params(page), { x: "1", dir: "down" }, "a parameter of someone else survives");
    await ctx.close();
    const no = await mount(browser, 1440, 820, { js, init: "history.replaceState = () => { throw new DOMException('too many calls', 'SecurityError'); };" });
    await press(no.page, "mvDir", 1);
    same([(await read(no.page)).count, no.errors], [lit({ dir: "up" }), []], "a refused address leaves the filter working");
    await no.ctx.close();
  }
}

async function shortBlock(browser, js, P) {
  for (const [w, h, extra] of [[960, 480, {}], [1440, 560, {}], [360, 410, PHONE], [390, 664, PHONE]]) {
    const tag = w + "x" + h, { ctx, page, errors } = await mount(browser, w, h, { js, context: extra }), f = await fit(page), c = await cut(page);
    P(f.side <= 0 && f.down > 0, tag + ": a window too short scrolls down and never sideways " + JSON.stringify(f));
    P(c.length === 0, tag + ": nothing is cut in it: " + c.slice(0, 3).join(" | "));
    const room = await page.evaluate(() => ["mvField", "mvNow"].map((id) => document.getElementById(id).getBoundingClientRect().height));
    P(room[0] >= 120 && room[1] >= 100, tag + ": the picture and the list keep their room: " + room.map(Math.round));
    await page.evaluate(() => document.querySelector("#mvNowNote .ui-more").scrollIntoView({ block: "center" }));
    P(await page.evaluate(() => { const b = document.querySelector("#mvNowNote .ui-more"), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === b; }), tag + ": the list's last line is not covered");
    if (w === 390) {
      await pickRow(page, ranked[2].t);
      await page.waitForSelector("#mvCardDlg[open]", { timeout: 4000 }).catch(() => {});
      const off = await page.evaluate(() => { const line = document.createRange(), x = document.getElementById("mvCardX").getBoundingClientRect(); line.selectNodeContents(document.getElementById("mvCardT")); const t = line.getBoundingClientRect(); return (x.top + x.bottom - t.top - t.bottom) / 2; });
      P(Math.abs(off) < 2, tag + ": the card's title stands on the line of its cross: " + off.toFixed(1) + " px off");
    }
    P(errors.length === 0, tag + ": no page error " + errors.join(" | "));
    await ctx.close();
  }
}

class Stop extends Error {}
const BLOCKS = { page: pageBlock, field: fieldBlock, scales: scalesBlock, list: listBlock, card: cardBlock, state: stateBlock, live: liveBlock, parts: partsBlock, sectors: sectorsBlock, hash: hashBlock, short: shortBlock };
async function exercise(browser, js, early, names) {
  const problems = [];
  const P = (c, m) => { if (c) { checks++; return; } problems.push(m); if (early) throw new Stop(m); };
  const same = (a, b, m) => P(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? "" : " " + JSON.stringify(a) + " != " + JSON.stringify(b)));
  for (const name of names) {
    try { await BLOCKS[name](browser, js, P, same); } catch (e) { if (process.env.MV_SAY && !(e instanceof Stop)) console.log(name, e); if (!(e instanceof Stop)) problems.push(name + " threw: " + String(e && e.message).split("\n")[0]); if (early) return problems; }
  }
  return problems;
}

const browser = await launch();
if (PART[0] === 0) {
  const bad = await exercise(browser, undefined, false, Object.keys(BLOCKS).filter((k) => !process.env.MV_BLOCK || new RegExp(process.env.MV_BLOCK).test(k)));
  eq(bad, [], "THE SHIPPED PAGE passes the whole exercise: " + bad.slice(0, 6).join("\n   "));
}

const rungFailures = (src) => {
  const bad = [];
  const sb = { globalThis: null };
  sb.globalThis = sb;
  vm.runInNewContext(src, sb);
  const X = sb.__MovesTest;
  const table = [[0.097, 0.032, 2], [-0.095, 0.032, 3], [Math.expm1(2.5 * 0.02), 0.02, 2], [Math.expm1(-2.5 * 0.02), 0.02, 2], [Math.expm1(3.01 * 0.02), 0.02, 3], [Math.expm1(1.99 * 0.02), 0.02, 0]];
  for (const [chg, sig, level] of table) {
    const got = X.rarityParts({ chg, sig, f2: 11, f3: 5 });
    if ((got ? got.level : 0) !== level) bad.push(`chg ${chg} on sig ${sig} is rung ${got ? got.level : 0}, the log return puts it at ${level}`);
    const run = X.sigRun([{ t: "AAA", chg, sig, f2: 11, f3: 5, ed: null, event: false }], 0.1);
    const it = run.items[0];
    if ((it.level === null ? 0 : it.level) !== level) bad.push(`the test puts chg ${chg} on sig ${sig} at rung ${it.level}, not ${level}`);
    const z = Math.log1p(chg) / sig;
    if (!(Math.abs((it.z === null ? NaN : it.z) - z) < 1e-12)) bad.push(`its typical days are ${it.z}, not ${z}`);
  }
  const total = X.sigRun([{ t: "AAA", chg: -1, sig: 0.02, f2: 11, f3: 5, ed: null, event: false }], 0.1).items[0];
  if (total.state !== "nomove" || total.p !== null || total.z !== null) bad.push(`a change of -100% is state ${total.state}, not a move that cannot be tested`);
  return bad;
};
eq(rungFailures(JS), [], "the rung of a move, the test's rung and its typical days are read off the log return, the way the nightly counts are");

const unplacedFailures = (src) => {
  const bad = [];
  const sb = { globalThis: null };
  sb.globalThis = sb;
  vm.runInNewContext(src, sb);
  const X = sb.__MovesTest;
  const mover = (t, event) => ({ t, chg: 0.09, sig: 0.02, f2: 3, f3: 1, event });
  const run = X.sigRun([mover("U0", null), mover("U1", undefined), mover("OK", false), mover("EV", true)], 0.1);
  const states = run.items.map((i) => i.state).join(",");
  if (states !== "unplaced,unplaced,tested,event") bad.push(`states ${states}`);
  if (run.m !== 1 || run.tested !== 1) bad.push(`the correction counts ${run.m} names, not the one placed`);
  if (run.items[0].p !== null || run.items[0].adj !== null || run.items[0].counted !== false) bad.push("an unplaced name carries a p");
  const sec = X.sectorStats([{ t: "A", chg: 0.5, iv: 0.3, sector: "X", event: null }, { t: "B", chg: 0.5, iv: 0.3, sector: "X" }], null)[0];
  if (sec.n !== 0 || sec.apart !== 0 || sec.median !== null || sec.why !== "Earnings are not separated, so no median.") bad.push(`sector of unplaced names: ${JSON.stringify([sec.n, sec.apart, sec.median, sec.why])}`);
  const mixed = X.sectorStats([{ t: "A", chg: 0.5, iv: 0.3, sector: "X", event: false }, { t: "B", chg: 0.5, iv: 0.3, sector: "X", event: null }], 21)[0];
  if (mixed.n !== 1 || mixed.apart !== 0) bad.push(`a placed name beside an unplaced one: n ${mixed.n}, apart ${mixed.apart}`);
  return bad;
};
eq(unplacedFailures(JS), [], "a name whose earnings state is not placed is neither tested nor counted in a sector median, and the correction counts only placed names");
for (const [run, list] of [[unplacedFailures, [
  ["an unplaced name tested", 'if (x.event !== true && x.event !== false) return { t: x.t, state: "unplaced"', 'if (false) return { t: x.t, state: "unplaced"'],
  ["an unplaced name counted in the median", "if (r.event === false) b.ms.push(m);", "if (r.event !== true) b.ms.push(m);"],
  ["an unplaced name counted as set apart", "apart: b.measured - n - b.unplaced,", "apart: b.measured - n,"],
  ["an unplaced sector given the all-event sentence", "b.unplaced > 0 ? WHY_UNPLACED : allEvent(hz)", "allEvent(hz)"],
]], [rungFailures, [
  ["the rung read off the simple change", "const level = Math.abs(lm) >= 3 * x.sig ? 3 : Math.abs(lm) >= 2 * x.sig ? 2 : 0;", "const level = Math.abs(x.chg) >= 3 * x.sig ? 3 : Math.abs(x.chg) >= 2 * x.sig ? 2 : 0;"],
  ["the test's rung read off the simple change", "const level = Math.abs(lm) >= 3 * sig ? 3 : 2;", "const level = Math.abs(chg) >= 3 * sig ? 3 : 2;"],
  ["the test's typical days from the simple change", "const z = lm / sig;", "const z = chg / sig;"],
  ["a total loss said to have no typical day", 'state: "nomove", z: null', 'state: "noscale", z: null'],
]]]) for (const [why, from, to] of list) {
  ok(JS.split(from).length === 2, `the planted build "${why}" targets one line`);
  ok(run(JS.replace(from, to)).length > 0, `the table fails the planted build "${why}"`);
}

const MUTANTS = [
  ["list", "IV-days without the square root of 252", "(num(chg) === null || num(iv) === null || !(iv > 0) ? null : chg / (iv / SQRT_YEAR))", "(num(chg) === null || num(iv) === null || !(iv > 0) ? null : chg / iv)"],
  ["list", "typical days lose their sign", "logMove(r.chg) !== null ? logMove(r.chg) / sig : null", "logMove(r.chg) !== null ? Math.abs(logMove(r.chg)) / sig : null"],
  ["scales", "a name with no typical day drawn at zero", "logMove(r.chg) !== null ? logMove(r.chg) / sig : null", "logMove(r.chg) !== null ? logMove(r.chg) / sig : 0"],
  ["scales", "dot area linear in market cap", "rMax * Math.sqrt(cap / capMax)", "rMax * (cap / capMax)"],
  ["list", "the earnings window one session short", ": F.earn(r, hz, j);", ": F.earn(r, hz - 1, j);"],
  ["list", "the report-session column ignored", "rd: rd ? rd[i] : null, rdMax: num(un[t])", "rd: null, rdMax: num(un[t])"],
  ["list", "the unstated-time ages ignored", "rdMax: num(un[t]), edMax: F.later", "rdMax: null, edMax: F.later"],
  ["live", "the forward unstated-time ages ignored", "edMax: F.later(eu, u.edUnstatedThrough, t, ed ? ed[i] : null), sector: sector(i)", "edMax: null, sector: sector(i)"],
  ["live", "the forward unstated-time map read straight", "edMax: F.later(eu, u.edUnstatedThrough, t, ed ? ed[i] : null), sector: sector(i)", "edMax: num(eu[t]), sector: sector(i)"],
  ["live", "the horizon the map is complete through ignored", "F.later(eu, u.edUnstatedThrough, t, ed ? ed[i] : null)", "F.later(eu, undefined, t, ed ? ed[i] : null)"],
  ["live", "every name outside the map read as stated", "F.later(eu, u.edUnstatedThrough, t, ed ? ed[i] : null)", "F.later(eu, 99, t, ed ? ed[i] : null)"],
  ["live", "the live rows lose the forward unstated-time ages", 'edMax: pick(t, "edMax"), sector: pick(t, "sector")', 'edMax: null, sector: pick(t, "sector")'],
  ["live", "a live session placed as the nightly's own", "const j = S.hz === null ? null : F.elapsed(S.day, S.ahead, s.session);", "const j = S.hz === null ? null : 0;"],
  ["card", "the window taken from nowhere", "S.hz = got.hz;", "S.hz = 21;"],
  ["list", "names near a report ranked with the rest", "now: S.earn ? ev : ok.filter((x) => !x.event).sort(byA)", "now: S.earn ? ev : ok.sort(byA)"],
  ["list", "the 1-in-250 floor removed", "SESSIONS / hits > FLOOR_N", "SESSIONS / hits > FLOOR_N * 4"],
  ["list", "the two and three typical day counts swapped", "const hits = level === 3 ? x.f3 : level === 2 ? x.f2 : null;", "const hits = level === 3 ? x.f2 : level === 2 ? x.f3 : null;"],
  ["list", "a hyphen for a minus", "const signed = (m) => (m < 0 ? MINUS :", 'const signed = (m) => (m < 0 ? "-" :'],
  ["list", "up and down swapped", 'const dirOf = (m) => (m > 0 ? "up" : m < 0 ? "dn" : "fl");', 'const dirOf = (m) => (m > 0 ? "dn" : m < 0 ? "up" : "fl");'],
  ["list", "Up shows fallers", '!(S.dir === "up" && !(x.m > 0))', '!(S.dir === "up" && !(x.m < 0))'],
  ["live", "Freeze does not hold the order", "function holding() { return S.frozen || S.listHeld; }", "function holding() { return S.listHeld; }"],
  ["live", "a pointer in the list does not hold it", "function holding() { return S.frozen || S.listHeld; }", "function holding() { return S.frozen; }"],
  ["scales", "the squares dropped", 'const PINS = ["SPY", "QQQ"];', 'const PINS = ["SPYX"];'],
  ["scales", "the axis set by the single largest name", "const DOMAIN_Q = 0.995;", "const DOMAIN_Q = 1;"],
  ["page", "the read time printed in UTC", "F.time(readAt)", 'new Date(readAt).toISOString().slice(11, 16) + " UTC"'],
  ["scales", "every step asks for a card at once", "else cardTimer = setTimeout(() => { if (S.sel === t) run(); }, 220);", "else run();"],
  ["list", "the market cap column used as the typical day", "sig: sig ? sig[i] : null, f2", "sig: cap ? cap[i] / 1e12 : null, f2"],
  ["scales", "a boundary drawn", "s += '<line class=\"ref\" data-ref=\"y1\"", "s += '<path class=\"boundary\" d=\"M0,0\"/><line class=\"ref\" data-ref=\"y1\""],
  ["list", "the percent change multiplied twice", "const pct = (v) => F.pct(v, 1, true);", "const pct = (v) => F.pct(v * 100, 1, true);"],
  ["card", "no correction: the raw p against the level", 'const flag = it.state === "tested" && adj[i] <= q;', 'const flag = it.state === "tested" && it.p <= q;'],
  ["card", "no add-one in the rate", "p: (hits + 1) / (SESSIONS + 1) };\n  }\n  function sigRun", "p: hits / SESSIONS };\n  }\n  function sigRun"],
  ["card", "names below 2 left out of the correction", 'state: "below", z, level: null, hits: null, p: 1 };', 'state: "below", z, level: null, hits: null, p: null };'],
  ["card", "names near a report tested", 'if (x.event === true) return { t: x.t, state: "event"', 'if (false) return { t: x.t, state: "event"'],
  ["card", "an earnings state that is not placed read as no event", "? EARN_EVENT[st] : null;", "? EARN_EVENT[st] : false;"],
  ["list", "a report of unstated time not set apart", "unstated: true, after: true", "unstated: false, after: true"],
  ["card", "a report of unstated time called a reaction", 'const tagText = (x) => (x.state === "unstated" ? "Report time not stated"', 'const tagText = (x) => (x.state === "unstated" ? "Reaction session"'],
  ["list", "the unstated time not said in the list", 'x.state === "unstated" ? "time unstated" : x.state === "reaction"', 'x.state === "reaction"'],
  ["card", "the flagged sentence on every tested name", 'if (g.state === "tested") return g.flag ? SIG_FLAGGED_LINE : SIG_PLAIN_LINE;', 'if (g.state === "tested") return SIG_FLAGGED_LINE;'],
  ["card", "the foot counts the tested as standing out", 'M.sg.flagged + " of " + plural(', 'M.sg.tested + " of " + plural('],
  ["card", "the foot gives the tested count as the corrected count", '"Corrected for " + F.int(M.sg.m)', '"Corrected for " + F.int(M.sg.tested)'],
  ["card", "the adjusted p is the raw p", '", adjusted " + x.sg.adj.toFixed(3)', '", adjusted " + x.sg.p.toFixed(3)'],
  ["card", "a dash with no reason beside it", 'const dashWhy = (why) => DASH + " " + why;', "const dashWhy = () => DASH;"],
  ["list", "a list dash with no reason beside it", 'q ? q.short : DASH + " " + whyShort(r)', "q ? q.short : DASH"],
  ["list", "one reason for every dash", 'return lm === null ? "no move" : Math.abs(lm) < 2 * x.sig ? "under 2x" : "no count"; };', 'return "no typical day"; };'],
  ["card", "the percentile called a rank", '["IV percentile", cf ?', '["IV rank", cf ?'],
  ["scales", "a ring on every name", "if (x.event) s += '<circle", "if (true) s += '<circle"],
  ["parts", "the name counted among its own peers", "if (r !== me && r.t !== t && !PINS.includes(r.t) && r.sector === me.sector", "if (!PINS.includes(r.t) && r.sector === me.sector"],
  ["parts", "the mean of the peers instead of the median", "const s = med(v);", "const s = v.reduce((a, b) => a + b, 0) / v.length;"],
  ["parts", "a missing change counted as a zero peer", "r.sector === me.sector && num(r.chg) !== null) v.push(r.chg);", "r.sector === me.sector) v.push(num(r.chg) === null ? 0 : r.chg);"],
  ["parts", "SPY and QQQ counted as peers", "!PINS.includes(r.t) && r.sector === me.sector", "r.sector === me.sector"],
  ["parts", "a floor of five peers", "const PEER_MIN = 10;", "const PEER_MIN = 5;"],
  ["parts", "the name's part rounded apart from the others", "tenths: tenthsOf(chg) - from });", "tenths: tenthsOf(chg - (peers ? peers.median : market)) });"],
  ["parts", "the market read from QQQ", 'rows.find((r) => r.t === "SPY");', 'rows.find((r) => r.t === "QQQ");'],
  ["parts", "the spread without the 1.4826", "z: d > 0 ? (chg - s) / d : null", "z: d > 0 ? (chg - s) / (d / MAD_SCALE) : null"],
  ["parts", "a part printed in hundredths", 'Math.abs(k / 10).toFixed(1) + "%"', 'Math.abs(k / 100).toFixed(1) + "%"'],
  ["parts", "the parts dropped", "if (parts) lead.append(parts);", ""],
  ["list", "the list near a report left empty", "now: S.earn ? ev : ok.filter", "now: S.earn ? [] : ok.filter"],
  ["list", "the list near a report under the other heading", 'S.earn ? "Around a report" : "Largest moves";', '"Largest moves";'],
  ["list", "a name with no typical day prints a bare dash", 'x.sig !== null ? pctText(x.sig) : dashWhy("none")', "x.sig !== null ? pctText(x.sig) : DASH"],
  ["page", "the typical day defined as a robust scale", "A typical day is the name's ordinary daily move over 252 sessions. It uses the median, so one wild day barely moves it.", "A typical day is a robust one-day scale from the last 252 sessions."],
  ["field", "the first line counts one tail", 'F.int(d.two.up + d.two.down) + " of "', 'F.int(d.two.up) + " of "'],
  ["field", "the first line prices one tail", "b(F.int(d.two.want))", "b(F.int(d.two.want / 2))"],
  ["field", "the priced count beside three left out", '(d.three.want < 1 ? "" : ", priced " + F.int(d.three.want))', '""'],
  ["field", "the filter left out of the picture", "lit: match(x), move: pct(x.chg)", "lit: true, move: pct(x.chg)"],
  ["field", "the picture in typical days", "z: x.m, cap: x.cap, event: x.event === true, lit: match(x)", "z: x.z || 0, cap: x.cap, event: x.event === true, lit: match(x)"],
  ["field", "a light read without its name's day", "readField(id) {\n    const x = id && S.model ? S.model.by.get(id) : null", "readField(id) {\n    const x = null"],
  ["list", "a year's volatility for the day's bracket", "im: r.iv / SQRT_YEAR", "im: r.iv"],
  ["list", "the path from the oldest closes", "c.c.slice(-42)", "c.c.slice(0, 42)"],
  ["list", "All opens the shown rows alone", "const rows = lists(S.model).now, dlg", "const rows = lists(S.model).now.slice(0, 12), dlg"],
  ["card", "the day's band on another day's card", "S.live === null && cf.asOf === S.day", "true"],
  ["card", "the band round the last close", "prev * (1 - day)", "last * (1 - day)"],
  ["state", "a failed read with no way back", '"The universe could not be loaded. (" + error.message + ")", true)', '"The universe could not be loaded. (" + error.message + ")")'],
  ["state", "Retry leaves the page empty", 'box.hidden = true; delete $("mv").dataset.empty; read();', "box.hidden = true; read();"],
  ["page", "a phone's row opens nothing", "if (o.open) openCard();", ""],
  ["page", "the card stays in the sheet when it closes", '$("mv").append($("mvRail"));', ""],
  ["sectors", "a name exactly on the line counted beyond it", "Math.abs(m) > SECTOR_BEYOND).length;", "Math.abs(m) >= SECTOR_BEYOND).length;"],
  ["sectors", "names near a report counted in the median", "if (r.event === false) b.ms.push(m);", "b.ms.push(m);"],
  ["sectors", "SPY and QQQ counted in their sector", "if (!r || PINS.includes(r.t)) continue;", "if (!r) continue;"],
  ["sectors", "a sector with no figures given a median of zero", "median: n ? med(b.ms) : null,", "median: n ? med(b.ms) : 0,"],
  ["sectors", "ties left in the order the rows came", "|| cmp(a.name, b.name));", ");"],
  ["sectors", "smallest median first", "(b.median === null ? 0 : b.median) - (a.median === null ? 0 : a.median)", "(a.median === null ? 0 : a.median) - (b.median === null ? 0 : b.median)"],
  ["sectors", "a share that rounds to nothing printed as 0%", 'return beyond > 0 && p === 0 ? "<1%" : p + "%";', 'return p + "%";'],
  ["sectors", "a flat median printed with a sign", "const flatten = (m) => ((m < 0 ? -1 : 1) * Math.round(Math.abs(m) * 10)) / 10 + 0;", "const flatten = (m) => m;"],
  ["sectors", "choosing a chosen sector does not clear it", 'S.sector = S.sector === key ? "" : key;', "S.sector = key;"],
  ["sectors", "Show all never offered", '$("mvSecMore").hidden = rows.length <= n;', '$("mvSecMore").hidden = true;'],
  ["sectors", "the count of names ignores the unmeasured", 'r.n === r.total ? plural(r.total, "name", "names") : r.n + " of " + plural(r.total, "name", "names")', 'plural(r.total, "name", "names")'],
  ["sectors", "the share taken over every name", 'r.beyond + " \u00b7 " + shareText(r.beyond, r.n));', 'r.beyond + " \u00b7 " + shareText(r.beyond, r.total));'],
  ["sectors", "a sector with no names measured can be chosen", "b.disabled = !r.measured;", ""],
  ["sectors", "the empty sector named Other", 'const NO_SECTOR = "No sector";', 'const NO_SECTOR = "Other";'],
  ["sectors", "more rows than fit", "Math.max(1, Math.min(rows.length, Math.floor(box.clientHeight / floor) || 1))", "rows.length"],
  ["sectors", "the pressed state never set", 'b.setAttribute("aria-pressed", String(S.sector === r.key));', 'b.setAttribute("aria-pressed", "false");'],
  ["sectors", "the filter key is the display name", "b.dataset.sector = r.key;", "b.dataset.sector = r.name;"],
  ["sectors", "a row draws every sector", '(x.sector || "__none") === r.key && !PINS.includes(x.t)).map', "true).map"],
  ["sectors", "a row draws the squares", '=== r.key && !PINS.includes(x.t)).map', "=== r.key).map"],
  ["hash", "a filter change never writes the address", 'keep({ dir: S.dir, earn: S.earn ? "1" : "", sector: S.sector });', ""],
  ["hash", "a pick never writes the name", "keep({ t });", ""],
  ["hash", "the picture never written", 'keep({ view: v === "field" ? "" : v });', ""],
  ["hash", "a picture the page lacks is trusted", 'VIEWS.includes(hq.get("view")) ? hq.get("view") : "field"', 'hq.get("view") || "field"'],
  ["hash", "Report near is not read from the address", 'S.earn = hq.get("earn") === "1";', "S.earn = false;"],
  ["hash", "a sector the universe lacks is trusted", 'S.sector = hs && S.rows.some((r) => (r.sector || "__none") === hs) ? hs : "";', 'S.sector = hs || "";'],
  ["hash", "a direction the page lacks is trusted", 'S.dir = ["up", "down"].includes(hq.get("dir")) ? hq.get("dir") : null;', 'S.dir = hq.get("dir");'],
  ["hash", "every change adds a history entry", 'history.replaceState(null, "", location.pathname + location.search', 'history.pushState(null, "", location.pathname + location.search'],
  ["hash", "a refused address change breaks the filter", 'try { history.replaceState(null, "", location.pathname + location.search + (h ? "#" + h : "")); } catch (e) { return; }', 'history.replaceState(null, "", location.pathname + location.search + (h ? "#" + h : ""));'],
  ["hash", "the card stays on a name the filter hides", "if (cur && !match(cur)) {", "if (false) {"],
  ["hash", "the re-picked name is pinned in the address", 'if (!pinned) keep({ t: "" });', ""],
  ["hash", "the re-pick takes a name with no typical day", ".find((x) => x.z !== null) || L.ok[0];", ".find((x) => true) || L.ok[0];"],
  ["hash", "the re-pick ignores a pinned address", "const pinned = /(^|&)t=/.test(location.hash.slice(1));", "const pinned = false;"],
  ["hash", "a filter change drops the other parameters", "const q = new URLSearchParams(location.hash.slice(1));\n    for (const k in o)", "const q = new URLSearchParams();\n    for (const k in o)"],
];
const SCENE_MUTANTS = [
  ["risers drawn red", 'q.z > 0 ? "up" : q.z < 0 ? "down" : "flat");', 'q.z > 0 ? "down" : q.z < 0 ? "up" : "flat");'],
  ["a filtered name still lit", "(l.q.lit === false ? 0.13 : 1)", "1"],
  ["the corner figures swapped", 'put(0, "start", e.two.down, "down", "fell");', 'put(0, "start", e.two.up, "down", "fell");'],
  ["each corner beside both tails", '"options priced " + F.int(e.two.want / 2)', '"options priced " + F.int(e.two.want)'],
  ["a filtered name still named", "l.q.z * side > 2 && l.q.lit !== false", "l.q.z * side > 2"],
  ["a dimmed light read", "if (d < near && l.q.lit !== false)", "if (d < near)"],
  ["the keys walk by name", "sort((a, b) => a.q.z - b.q.z || (a.id < b.id ? -1 : 1))", "sort((a, b) => (a.id < b.id ? -1 : 1))"],
  ["names past one, not two", "l.q.z * side > 2 &&", "l.q.z * side > 1 &&"],
  ["the lines at one implied day", 'for (const z of [-2, 2]) s("path", { class: "lx-hair", d: `M${Math.round(X(z)) + 0.5} ${head}V${base}` }, svgB);', 'for (const z of [-1, 1]) s("path", { class: "lx-hair", d: `M${Math.round(X(z)) + 0.5} ${head}V${base}` }, svgB);'],
  ["Escape does not let go", 'if (e.key === "Escape" && S.at)', "if (false)"],
];
const CSS_MUTANTS = [
  ["a short window squeezes the panes", "min-height: 680px; overflow: hidden; }", "min-height: 0; overflow: hidden; }"],
  ["the picture has no height on a phone", "  .mv-field { flex: none; height: 296px; }\n", ""],
  ["the strip of the pull takes the height of the card's head", "#mvCardH { min-height: 54px; ", "#mvCardH { "],
];
const BASE_MUTANTS = [["the ground fades in for a reader who asked for no motion", ":root { --dur-fade-slow: 0ms; }", ""]];
const only = process.env.MV_PLANT ? new RegExp(process.env.MV_PLANT) : null;
const PLANTS = [...MUTANTS.map(([block, name, from, to]) => ({ block, name, from, to, of: "page" })), ...SCENE_MUTANTS.map(([name, from, to]) => ({ block: "field", name, from, to, of: "picture" })), ...CSS_MUTANTS.map(([name, from, to]) => ({ block: "short", name, from, to, of: "sheet" })), ...BASE_MUTANTS.map(([name, from, to]) => ({ block: "page", name, from, to, of: "site's sheet" }))];
const SOURCE = { page: JS, picture: SCENE, sheet: CSS, "site's sheet": BASE };
for (const p of PLANTS) ok(SOURCE[p.of].split(p.from).length === 2 && p.from !== p.to, "the planted build changes the " + p.of + " exactly once: " + p.name);
for (const [i, p] of PLANTS.entries()) {
  if (!mine(i) || (only && !only.test(p.name))) continue;
  const wrong = SOURCE[p.of].replace(p.from, p.to);
  if (p.of === "picture") SCENE_OVERRIDE = wrong;
  if (p.of === "sheet") CSS_OVERRIDE = wrong;
  if (p.of === "site's sheet") BASE_OVERRIDE = wrong;
  const problems = await exercise(browser, p.of === "page" ? wrong : undefined, true, [p.block]);
  SCENE_OVERRIDE = CSS_OVERRIDE = BASE_OVERRIDE = null;
  ok(problems.length > 0, "PLANTED WRONG BUILD CAUGHT: " + p.name);
  if (process.env.MV_SAY) console.log("  " + p.name + " -> " + String(problems[0]).slice(0, 150));
}

await browser.close();
console.log(`\u2713 flows-moves-render${PART[1] > 1 ? ` (part ${PART[0] + 1} of ${PART[1]})` : ""}: ${checks} assertions \u2014 the Moves page in Chromium against a synthetic universe of the real shape, no server and no feed data: the first line and its figures against the bell, every name one light on its own implied days under a curve of as many names, the corners, the names on poles, the pointer and the keys; the second picture's dots, axes, squares and rings; the list and the names near a report in the leaf's words; the sectors, a row of lights each; the card with its year, band, parts, test and reasons, a failure and a Retry; the live roster, Freeze and a held list; the address; one screen on a desk, a page and a sheet on a phone, a short window; and ${PLANTS.length + SCENE_PURE.length} planted wrong builds that each fail`);
