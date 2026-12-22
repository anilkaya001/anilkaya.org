import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as DEFINE from "../shared/flows-define.js";
import { MEASURES } from "../shared/flows-ask-kit.js";
import { MARKET_OWN } from "../shared/flows-ask-define.js";
import { SIGMA_REF_WINDOW } from "../shared/flows-targets.js";
import { FALL_RULE } from "../shared/flows-fall.js";
import * as W from "./lib/ask-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const PAGES = fs.readdirSync(path.join(ROOT, "assets/js")).filter((f) => /^flows-.*\.js$/.test(f) && !/^flows-(?:define|bar-kit)\.bundle|^flows-bar-define/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, "assets/js", f), "utf8")).concat(fs.readdirSync(path.join(ROOT, "shared")).filter((f) => /^flows-(?:pages|page-|ask-)/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, "shared", f), "utf8"))).join("\n").toLowerCase();
const SHELL = fs.readFileSync(path.join(ROOT, "shared/flows-pages.js"), "utf8") + fs.readdirSync(path.join(ROOT, "shared")).filter((f) => /^flows-page-/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, "shared", f), "utf8")).join("");
const words = (s) => s.trim().split(/\s+/).length;
const U = W.universe({ n: 120, seed: 17 });

const PRINTED = [["Net calls", "netCalls"], ["Net puts", "netPuts"], ["0DTE", "odte"], ["Flow bias", "bias"], ["Breadth", "breadth"], ["Put/Call", "pc"], ["30-day implied", "iv30"], ["IV percentile", "ivp"], ["IV rank", "ivrank"], ["Max pain", "pain"], ["Call wall", "callWall"], ["Put wall", "putWall"], ["Gamma flip", "flip"], ["Dealer \u03b3", "gex"], ["Short interest", "si"],
  ["Next report", "report"], ["Relative volume", "rvol"], ["Market value", "mcap"], ["Implied less realised", "vrp"], ["25\u0394 put less call", "skew"], ["At the money", "atm"], ["Move, in typical days", "days"], ["Score", "score"], ["Agreement", "agr"], ["Conviction", "agr"], ["Side unknown", "noSide"], ["Bought, ask side", "bought"], ["Sold, bid side", "bidSide"], ["Win % (implied)", "win"], ["Premium \u00f7 collateral", "ratio"], ["  RSI : ", "rsi"], ["MAX PAIN.", "pain"],
  ["Next report, not confirmed", "report"], ["30-day implied, 23:16 TRT", "iv30"], ["Day change, 23:16 TRT", "chg"], ["One deviation, 5 sessions", "move5"], ["Implied, 10 sessions", "move10"], ["10d move", "move10"], ["Implied, 1 session", "move1"], ["Dealer gamma, all expiries", "gex"], ["Nearest 8, per 1%", "gexNear"], ["Touches it on the way", "touch"], ["Quotes allow", "quotes"], ["All 11 sectors", "sectorNet"], ["Bid and ask", "quote"]];
const HERE = [["long", "In its year", "range52"], ["market", "In its year", "ivp"], ["long", "Implied", "move10"], ["market", "Implied", "iv30"], ["events", "Implied", "erImplied"], ["watch", "Mon net", "prem"], ["short", "Today", "prem"], ["positioning", "Bought", null], ["market", "Bought", "breadth"], ["ledger", "Tilt", null], ["ledger", "Premium", "held"], ["flowlab", "Premium", "gross"], ["flowlab", "Calls", null], ["ticker", "Price", null], ["moves", "Latest flow", "prem"], ["overview", "IV", "iv30"], ["now", "IV", null]];
const TYPED = [["0dte share", "odteShare"], ["whats 0dte net", "odte"], ["what is 0dte", "zeroT"], ["median iv", "ivmed"], ["market iv", "ivmed"], ["what is iv", "impliedT"], ["p/c ratio", "pc"], ["pcr", "pc"], ["put call ratio", "pc"], ["ivr", "ivrank"], ["what is historical volatility", "rv"], ["what does beta mean", "beta"], ["52 week range", "range52"], ["highest beta stocks", null], ["most shorted names by short interest", null], ["largest gamma strike", "gexPeak"], ["term structure", "term"], ["what's the gamma flip", "flip"], ["what is a sweep", "sweepT"], ["banana", null], ["", null]];
const UNKEYED = ["Median", "Change", "Today", "SPY", "Implied, 5 days", "Implied, 9 sessions", "Bought, bid side", "Calls, last hour", "IV rank, 9 days"];

const TRUE = [["what does backwardation mean", /^Near options cost more volatility than later ones\. .*usual order is contango\.$/], ["what is contango", /^Later options cost more volatility than near ones\. .*reverse is called backwardation\.$/], ["what is a gamma wall", /call wall usually sits above the price, the put wall below it\.$/], ["what is 0dte", /^An option that expires today\. Only hours of time value are left in its premium\.$/], ["chance of touching", /^The chance the price reaches a level before the date\. Solved along the same curves/], ["term structure", /^Whether near options cost more volatility than later ones\./]];

function battery(D) {
  const fails = [], check = (c, m) => { if (!c) fails.push(m); }, same = (a, b, m) => { try { assert.deepEqual(a, b); } catch { fails.push(m + " (got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b) + ")"); } };
  const all = Object.entries(D.DEFS), owner = new Map(), said = new Set();
  check(all.length >= 40, "at least forty figures can be asked about (" + all.length + ")");
  for (const [k, d] of all) {
    check(d.title.length <= 34 && !/[.]$/.test(d.title), k + ": a short title (" + d.title + ")");
    for (const f of ["what", "how"]) {
      check(/^[A-Z0-9].*\.$/.test(d[f]) && words(d[f]) <= 14 && !/[.!?]\s/.test(d[f]), k + ": " + f + " is one sentence of at most fourteen words (" + d[f] + ")");
      check(!said.has(d[f]) || /^Close to close|^Summed by the feed|^Read from open interest|^Calls less|^Ask-side/.test(d[f]), k + ": " + f + " is its own sentence (" + d[f] + ")");
      said.add(d[f]);
      check(!/\bconviction\b|\bvendor\b|\btape\b|\bwill\b|\bshould\b|\b(?:buy|sell) (?:this|now)\b|\u2014/i.test(d[f]), k + ": " + f + " is plain: no forecast, no advice, no aside");
    }
    check(d.col === null || Object.hasOwn(MEASURES, d.col), k + ": its column is one the site measures");
    check(d.year === null || Object.hasOwn(MEASURES, d.year), k + ": and so is its own year's");
    for (const n of d.names) { const key = n.toLowerCase(); check(!owner.has(key), "the label \u201c" + n + "\u201d names one figure, not two (" + k + ", " + owner.get(key) + ")"); owner.set(key, k); }
    for (const q of [d.ask, d.all]) check(q === null || (/\?$/.test(q) && q.length <= 90 && !/\b(?:should|buy it|sell it)\b/i.test(q)), k + ": the question it offers is a question (" + q + ")");
    const shown = d.col !== null || d.names.some((n) => PAGES.includes(n)) || D.PLACES.some(([, x]) => x === k) || D.LOCAL.some(([, x]) => Object.values(x).includes(k)) || Object.hasOwn(MARKET_OWN, k) || Object.values(D.COLUMN_KEYS).includes(k);
    check(shown, k + ": it is printed somewhere on the site under one of its names");
    same(D.keyOf(k), k, k + ": it is found by its own name");
  }
  for (const [label, k] of PRINTED) same(D.keyOfLabel(label), k, "the printed label \u201c" + label + "\u201d");
  for (const label of UNKEYED) same(D.keyOfLabel(label), null, "a label that says another side, day or horizon borrows no definition: \u201c" + label + "\u201d");
  same([D.keyOfLabel("Weather"), D.keyOfLabel(""), D.keyOfLabel(null), D.keyOf("weather"), D.keyOf("__proto__"), D.askable("constructor"), D.askable("weather", W.A)], [null, null, null, null, null, null, null], "a label the site does not define is not explained");
  for (const [k, d] of all) if (d.col && !["chg", "ivdays"].includes(k)) check(D.keyOf(d.col) !== null, k + ": a view's column finds a definition (" + d.col + ")");
  for (const [k, d] of Object.entries(D.DEFS)) { const m = D.keyOfWords("what is " + d.title + "?"); same(m && m.key, k, "EVERY DEFINITION IS FOUND BY ITS OWN TITLE: " + d.title); }
  for (const [q, re] of TRUE) { const m = D.keyOfWords(q), d = m && D.defOf(m.key); check(!!d && re.test(d.what + " " + d.how), "WHAT IS SAID OF A TERM IS TRUE OF THAT TERM AND OF EVERY CASE: " + q + " (" + (d && d.what + " " + d.how) + ")"); }
  for (const [q, k] of TYPED) { const m = D.keyOfWords(q); same(m && m.key, k, "typed as a person would: " + q); }
  same([D.askable("iv30", W.A), D.askable("iv30"), D.askable("tide", W.A)], ["Is " + W.A + " vol rich?", "Which names have the highest implied volatility?", "How is the tide today?"], "the question it offers is about the name it stands on, else about the market");
  for (const [selector, k] of D.PLACES) {
    check(Object.hasOwn(D.DEFS, k), "the place " + selector + " is defined");
    for (const part of selector.split(",")) { const last = /([#.])([A-Za-z][\w-]*)(?:\[[^\]]*\])?$/.exec(part.trim()); check(last && PAGES.includes(last[2].toLowerCase()), "the place " + part.trim() + " is on a page"); }
  }
  for (const [q, names] of D.LOCAL) {
    for (const [label, k] of Object.entries(names)) check(k === null || Object.hasOwn(D.DEFS, k), q + ": \u201c" + label + "\u201d is defined or said to be nothing");
    for (const part of q.split(",")) { const slug = /data-flows-page="(\w+)"/.exec(part), last = /\.([a-z][\w-]*)/.exec(part); check(slug ? SHELL.includes(slug[1]) : last && PAGES.includes(last[1]), "the place " + part.trim() + " is on a page"); }
  }
  for (const [page, label, k] of HERE) same(D.keyOfLabel(label, (q) => q.includes('data-flows-page="' + page + '"')), k, "ONE WORD, TWO PAGES, TWO MEANINGS: \u201c" + label + "\u201d on " + page);
  same(D.keyOfLabel("Health Care", (q) => q === ".nb-tags"), "held", "a light of the flow network carries the premium of the windows it holds");
  for (const [col, k] of Object.entries(D.COLUMN_KEYS)) check(Object.hasOwn(D.DEFS, k), "the board column " + col + " is defined");

  check(new RegExp("\\b" + SIGMA_REF_WINDOW + " sessions").test(D.DEFS.sig.how), "the typical day's window is the one it is computed on (" + SIGMA_REF_WINDOW + ")");
  check(FALL_RULE !== null && /\b14 sessions/.test(D.DEFS.rsi.what) && /\b30-day average/.test(D.DEFS.rvol.how) && /root of 252/.test(D.DEFS.rv.how), "and the other windows are said");

  for (const [k, d] of all) {
    if (!d.col) { same(D.placed(k, U, W.A), null, k + ": with no column it is placed nowhere"); continue; }
    const vals = W.cellsOf(U, d.col).map((v) => (v === null || !d.h ? v : v * Math.sqrt(d.h / 252))), have = vals.filter((v) => v !== null).sort((a, b) => a - b);
    for (const t of [W.A, W.B, U.t[40], U.t[77], null]) {
      const p = D.placed(k, U, t), v = t === null ? null : vals[U.t.indexOf(t)], at = k + (t ? " for " + t : "") + ": ";
      if (v === null) { same([p.value, p.pct, p.said], [null, null, null], at + "a figure that is not there is never a zero"); }
      else {
        const below = have.filter((x) => x < v).length, level = have.filter((x) => x === v).length;
        check(Math.abs(p.value - v) < 1e-12, at + "its value is the night's own");
        same(p.pct, Math.round((100 * (below + level / 2)) / have.length), at + "its place is the share of names under it");
        check(typeof p.said === "string" && /\d/.test(p.said) && !/NaN|undefined/.test(p.said), at + "and it is printed (" + p.said + ")");
      }
      same(p.n, have.length, at + "among the names that carry it");
      if (p.dist) {
        const mid = have.length / 2, med = have.length % 2 ? have[Math.floor(mid)] : (have[mid - 1] + have[mid]) / 2;
        check(Math.abs(p.dist.median - med) <= 1e-7 * Math.max(1, Math.abs(med)) && p.dist.counts.reduce((a, b) => a + b, 0) === have.length, at + "the spread holds every one of them and its middle is the middle name");
      }
      if (d.year) same(p.year, t === null ? null : W.cellsOf(U, d.year)[U.t.indexOf(t)] === null ? null : Math.round(W.cellsOf(U, d.year)[U.t.indexOf(t)]), at + "and its own year is the stored percentile");
    }
  }
  for (const u of [null, {}, { t: null }, { t: [W.A], cols: {}, units: {} }, { t: [W.A], cols: { iv30: "x" }, units: { iv30: ["x", 0] } }]) same(D.placed("iv30", u, W.A), null, "with the night unread nothing is placed");
  same(D.placed("iv30", U, "SYZ999").pct, null, "and a name that is not listed has no place");
  return fails;
}

deep(battery(DEFINE), [], "EVERY FIGURE IS EXPLAINED ONCE: " + Object.keys(DEFINE.DEFS).length + " definitions of at most two short sentences, each printed somewhere, each placed among every name by an independent count");
checks += Object.keys(DEFINE.DEFS).length * 14 + PRINTED.length + 160;

const PLANTS = [
  ["one curve's name for its reverse", [["[\"contango\"], \"term\", { ask: RICH }", "[\"contango\", \"backwardation\"], \"term\", { ask: RICH }"], ["[\"backwardation\", \"inverted term structure\"]", "[\"inverted term structure\"]"]]],
  ["a wall said to stand on one side always", [["The call wall usually sits above", "The call wall sits above"]]],
  ["an option with intrinsic value called all time value", [["Only hours of time value are left in its premium.", "Its premium is all time value for the hours left."]]],
  ["one label for two figures", [['["max pain"], { ask: GAMMA }', '["max pain", "call wall"], { ask: GAMMA }']]],
  ["a definition of two sentences in one", [['"The strike that holds the most call gamma."', '"The strike that holds the most call gamma. It is a level."']]],
  ["a forecast in a definition", [['"The strike that holds the most put gamma."', '"The strike where the price will find support."']]],
  ["a figure no page prints", [['["max pain"], { ask: GAMMA }', '["utmost pain"], { ask: GAMMA }']]],
  ["a missing figure read as zero", [["(typeof v === \"number\" && Number.isFinite(v) ? (d.h ? moveOver(v / unit[1], d.h) : v / unit[1]) : null)", "(d.h ? moveOver((v || 0) / unit[1], d.h) : (v || 0) / unit[1])"]]],
  ["a place among the names above", [["pct: v === null || v === undefined ? null : shareBelow(vals, v)", "pct: v === null || v === undefined ? null : 100 - shareBelow(vals, v)"]]],
  ["the first name's year for every name", [["universe.cols[d.year][i] : null", "universe.cols[d.year][0] : null"]]],
  ["the market's question on a name", [["return t && d.ask ? d.ask.replaceAll(\"{t}\", t) : d.all || null;", "return d.all || null;"]]],
  ["a place that is not on a page", [["[\".hm-qiv\", \"iv30\"]", "[\".hm-iv-old\", \"iv30\"]"]]],
  ["one page's word taken for another's", [["for (const [q, names] of at && own ? LOCAL : []) {", "for (const [q, names] of []) {"]]],
  ["a word that is nothing here given a meaning", [["{ bought: null, sold: null }", "{ bought: \"breadth\", sold: \"breadth\" }"]]],
  ["the last hour read as the session", [["days?|hours?|expir", "days?|expir"]]],
  ["the wrong window for a typical day", [["log return of 252 sessions", "log return of 63 sessions"]]],
  ["a ranking answered with a definition", [["return RANKED.test(own.replace(m[1], \" \")) ? null : {", "return {"]]],
  ["the short word taken from inside the long one", [[".sort((a, b) => b[0].length - a[0].length).map(([n, k]) => [new RegExp(", ".sort((a, b) => a[0].length - b[0].length).map(([n, k]) => [new RegExp("]]],
  ["labels matched to the letter", [["String(s || \"\").toLowerCase()", "String(s || \"\")"]]],
];
for (const [title, transforms] of PLANTS) { const M = await loadMutated("shared/flows-define.js", transforms); ok(battery(M).length > 0, "PLANTED: " + title + " must fail"); }

console.log(`\u2713 flows-define: ${checks} checks; ${Object.keys(DEFINE.DEFS).length} figures explained, placed and tied to where they are printed, ${PLANTS.length} planted wrong builds fail`);
