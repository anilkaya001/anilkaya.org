import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bootModules } from "./lib/ui-boot.mjs";
import { FLOWS_PAGES, strategyView, viewPage } from "../shared/flows-pages.js";
import { viewName } from "../server/routes/flows-pages.js";
import { FORECAST_ALT, MODAL_ALT } from "../shared/flows-ask.js";

const FILES = ["flows-view-kit.js", "flows-view-stage.js"], read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const SCRIPTS = ["assets/js/flows-view-kit.js", "assets/js/flows-view-stage.js", "assets/js/flows-view-card.js", "assets/js/flows-view.js"], CSS = "assets/css/flows-view.css";
let checks = 0, planted = 0;
const ok = (c, m) => { if (!c) assert.fail(m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); checks++; };
const near = (a, b, tol, m) => ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${m}: ${a} against ${b}`);
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const load = (patches = {}) => { const box = bootModules(["flows-ui.js", ...FILES], patches), w = box.window; box.URLSearchParams = URLSearchParams; return { K: w.FlowsUI.viewKit, G: w.FlowsUI.viewStage, F: w.FlowsUI.F }; };

const pay = (legs, cost, S) => legs.reduce((v, l) => v + l.qty * 100 * (l.type === "C" ? Math.max(0, S - l.K) : Math.max(0, l.K - S)), 0) - cost;
function someCard(r) {
  const n = 1 + Math.floor(r() * 4), legs = Array.from({ length: n }, () => ({ type: r() < 0.5 ? "C" : "P", K: 60 + 5 * Math.floor(r() * 16), qty: r() < 0.5 ? 1 : -1 }));
  return { legs, cost: Math.round((r() - 0.4) * 900) };
}
const VERTICAL = { legs: [{ type: "C", K: 100, qty: 1 }, { type: "C", K: 110, qty: -1 }], cost: 400, breakevens: [104] };
const STRANGLE = { legs: [{ type: "P", K: 90, qty: 1 }, { type: "C", K: 110, qty: 1 }], cost: 300, breakevens: [87, 113] };

const BATTERY = {
  address({ K }) {
    eq(K.readAddress("?t=nvda&e=2027-01-15&p=128.4,141.2,155"), { t: "NVDA", e: "2027-01-15", p: [128.4, 141.2, 155] }, "a full address reads as name, expiry and three prices");
    eq(K.readAddress("?t=BRK.B"), { t: "BRK.B", e: null, p: null }, "a name with a dot");
    for (const bad of ["", "?", "?t=", "?t=%3Cb%3E", "?t=1ABC", "?t=ABCDEFGHIJKL", "?t=A%20B"]) eq(K.readAddress(bad).t, null, `no name in ${JSON.stringify(bad)}`);
    for (const bad of ["2027-1-15", "15-01-2027", "2027-01-15T00", "x"]) eq(K.readAddress("?t=A&e=" + bad).e, null, `no expiry in ${bad}`);
    for (const bad of ["1,2", "1,2,3,4", "3,2,1", "1,1,2", "0,1,2", "-1,1,2", "1,x,2", "1,,2", "1,2,Infinity", ",,"]) eq(K.readAddress("?t=A&p=" + bad).p, null, `no prices in ${bad}`);
    const r = rng(3);
    for (let i = 0; i < 200; i++) {
      const p = [20 + r() * 50, 80 + r() * 50, 140 + r() * 900], back = K.readAddress(K.writeAddress({ t: "BF-B", e: "2027-01-15", p }));
      ok(back.t === "BF-B" && back.e === "2027-01-15" && back.p.every((v, k) => Math.abs(v - p[k]) <= 0.005 + 1e-9), "an address reads back to the cent");
    }
    eq(K.writeAddress({ t: "SPY" }), "?t=SPY", "nothing drawn, nothing written");
    eq(K.writeAddress({ t: "SPY", e: "2027-01-15", p: [128.4, 141.2, 1.005] }), "?t=SPY&e=2027-01-15&p=128.4,141.2,1.01", "prices as short as they are, rounded as the page prints them");
    eq(K.labHref("SYA101", "2027-01-15", [{ sym: "SYA101270115C00100000", qty: 1 }, { sym: "SYA101270115P00090000", qty: -1 }]), "/flows/strategy/?view=lab&t=SYA101&s=custom&expiry=2027-01-15&legs=SYA101270115C00100000@1,SYA101270115P00090000@-1", "the lab's own address with signed legs");
    eq(K.labHref("SPY", "2027-01-15", []), "/flows/strategy/?view=lab&t=SPY&s=custom&expiry=2027-01-15", "and without");
  },

  odds({ K }) {
    eq([0.37, 0.005, 0.0049, 0, 0.9949, 0.995, 0.9999, 1].map(K.odds), ["37%", "1%", "<1%", "0%", "99%", ">99%", ">99%", "100%"], "a chance that is not certain is never printed as certain, nor one that is not nil as nil");
  },

  opening({ K }) {
    const at = (days, monthlies = []) => K.openingOf(days.map((d) => ({ days: d, expiry: String(d) })), (e) => monthlies.includes(Number(e)));
    eq([at([2, 9, 31, 60]), at([10, 25, 32, 60], [25]), at([1, 2, 3]), at([2, 95]), at([2, 140]), at([])], [2, 1, 2, 1, 0, -1], "the expiry nearest thirty days, a monthly before a weekly nine days nearer, and one of this week only when nothing else is near");
    const ideas = { rows: [{ t: "AAA", grade: 2 }, { t: "CCC", grade: 3 }, { t: "BBB", grade: 3 }, { t: "<b>", grade: 9 }, null, { grade: 9 }] }, board = (rows) => ({ rows });
    eq(K.strongestOf(ideas, [board([{ t: "BBB", cnv: 40 }]), board([{ t: "CCC", cnv: 71 }])]), "CCC", "the best grade, then the stronger score");
    eq(K.strongestOf(ideas, [null, board([])]), "BBB", "then the alphabet, so one night has one answer");
    eq([K.strongestOf(null, []), K.strongestOf({ rows: [] }, [board([{ t: "AAA", cnv: 9 }])])], [null, null], "no idea, no name");
  },

  motion({ K }) {
    const a = { c: 0.01, sL: 0.5, sR: 2 }, b = { c: -0.03, sL: 2, sR: 0.5 };
    for (const [k, v] of [[0, a], [1, b]]) for (const e of ["c", "sL", "sR"]) near(K.blend(a, b, k)[e], v[e], 1e-12, "a blend ends where it should");
    near(K.blend(a, b, 0.5).sL, 1, 1e-12, "half way between half and double is one");
    let last = -1;
    for (let i = 0; i <= 200; i++) { const v = K.glide(i / 200); ok(v >= last - 1e-12 && v >= -1e-12 && v <= 1 + 1e-12, "a glide never turns back or runs past"); last = v; }
    near(K.glide(0), 0, 1e-12, "a glide starts at rest"); near(K.glide(1), 1, 1e-12, "and arrives");
    const m = [90, 100, 110];
    eq(K.compare(m, m), { move: 0, width: 0, lean: 0 }, "the market against itself");
    const up = K.compare(m, m.map((p) => p * 1.05));
    near(up.move, 0.05, 1e-12, "five per cent higher"); near(up.width, 0, 1e-12, "and no wider"); eq(up.lean, 0, "and not leaning");
    const wide = K.compare(m, m.map((p, i) => 100 * Math.pow(p / 100, 1.4)));
    near(wide.width, 0.4, 1e-9, "forty per cent wider"); eq(wide.lean, 0, "a view wider on both sides does not lean");
    eq([K.compare(m, [90, 100, 125]).lean, K.compare(m, [75, 100, 110]).lean], [1, -1], "a longer upper side leans up, a longer lower side down");
  },

  payoff({ K }) {
    const r = rng(17);
    for (let t = 0; t < 500; t++) {
      const card = someCard(r), S = 40 + r() * 130, h = 1e-4;
      near(K.payAt(card, S), pay(card.legs, card.cost, S), 1e-6, "one lot at a price");
      if (!card.legs.some((l) => Math.abs(l.K - S) < 0.01)) near(K.slopeAt(card, S) * 100, (pay(card.legs, 0, S + h) - pay(card.legs, 0, S - h)) / (2 * h), 1e-3, "its slope");
      const seen = new Map(K.corners(card).map((c) => [c.K, c]));
      for (const strike of new Set(card.legs.map((l) => l.K))) {
        const turn = pay(card.legs, 0, strike + 1) - 2 * pay(card.legs, 0, strike) + pay(card.legs, 0, strike - 1), c = seen.get(strike);
        if (Math.abs(turn) < 1e-6) { ok(!c, "a strike whose legs cancel is no corner"); continue; }
        ok(c && c.turn === Math.sign(turn) && c.over === turn < 0, "a corner bends the way the payoff does");
      }
      const a = 50, b = 150, xs = [a, ...[...new Set(card.legs.map((l) => l.K))].filter((k) => k > a && k < b).sort((x, y) => x - y), b], ys = xs.map((x) => pay(card.legs, card.cost, x));
      for (const value of [Math.min(...ys), Math.max(...ys)]) {
        const got = K.level(card, value, a, b), flat = xs.slice(1).map((x, i) => (Math.abs(ys[i] - value) < 0.5 && Math.abs(ys[i + 1] - value) < 0.5 ? x - xs[i] : 0)), most = Math.max(...flat);
        ok(got && Math.abs(pay(card.legs, card.cost, got[0]) - value) < 0.5 && Math.abs(pay(card.legs, card.cost, (got[0] + got[1]) / 2) - value) < 0.5, "a level stands where the payoff has it");
        near(got[1] - got[0], most, 1e-9, "on its longest flat piece");
      }
    }
    eq(K.level(VERTICAL, 5000, 50, 150), null, "a value the payoff never takes has no place");
    eq(K.evens(VERTICAL), [{ at: 104, side: 1 }], "a debit call spread turns to profit upward");
    eq(K.evens(STRANGLE), [{ at: 87, side: -1 }, { at: 113, side: 1 }], "a strangle on both sides, outward");
  },

  bevel({ G }) {
    ok(G.GLASS.INDEX === 1.5168 && Object.isFrozen(G.GLASS), "crown glass at the sodium line");
    near(Math.hypot(...G.GLASS.KEY), 1, 1e-3, "the lamp's direction has length one");
    ok(G.GLASS.KEY[0] < 0 && G.GLASS.KEY[1] < 0, "and stands up and to the left");
    for (let i = 1; i < 32; i++) {
      const v = 1 - i / 32, deep = Math.sqrt(1 - v * v), N = [v, deep], I = [0, -1], eta = 1 / 1.5168, cos = -(N[0] * I[0] + N[1] * I[1]), k = eta * cos - Math.sqrt(1 - eta * eta * (1 - cos * cos)), T = [eta * I[0] + k * N[0], eta * I[1] + k * N[1]];
      near(G.bend(i / 32), Math.abs(T[0] / T[1]) * deep, 1e-9, `a line under the bevel at ${i}/32 stands where Snell's law in vector form puts it`);
    }
    eq([G.bend(0), G.bend(1), G.bend(-1), G.bend(2)], [0, 0, 0, 0], "flat glass and no glass leave a line where it is");
  },

  axis({ G }) {
    const r = rng(29), steps = [1, 2, 2.5, 5, 10];
    for (let t = 0; t < 500; t++) {
      const span = Math.exp(r() * 12 - 3), n = 3 + Math.floor(r() * 25), s = G.niceStep(span, n), p = Math.pow(10, Math.floor(Math.log10(s) + 1e-9));
      ok(steps.some((m) => Math.abs(s / p - m) < 1e-6 || Math.abs(s / p * 10 - m) < 1e-6), `a round step: ${s}`);
      ok(s >= span / n * (1 - 1e-9) && s <= span / n * 2.5 * (1 + 1e-9), "no more marks than asked, and no more than two and a half times fewer");
    }
    for (const [W, H, o] of [[1948, 1270, { head: 80, foot: 60 }], [1030, 700, { head: 60, foot: 50 }], [358, 560, { head: 90, foot: 110 }], [288, 440, { head: 90, foot: 110 }]]) {
      const L = G.layout(W, H, o);
      ok(L.phone === W < 620 && L.top > o.head && L.base > L.top && L.payTop > L.base && L.payBot > L.payTop && L.payBot < H - o.foot, `${W}x${H}: heading, curves, axis, payoff and presets stand one under the other`);
      ok((L.base - L.top) > 1.4 * (L.payBot - L.payTop), "and the curves have the larger share");
    }
  },

  labels({ G }) {
    const r = rng(31), gap = 10, lo = 16, hi = 900;
    for (let t = 0; t < 300; t++) {
      const items = Array.from({ length: 2 + Math.floor(r() * 3) }, (_, i) => ({ x: lo + r() * (hi - lo), w: 40 + r() * 90, rank: i, pull: i ? 1 : 40, id: i })), out = G.spread(items, gap, lo, hi);
      ok(out.length === items.length, "nothing is dropped while there is room");
      out.forEach((m, i) => { ok(m.at - m.w / 2 >= lo - 1e-6 && m.at + m.w / 2 <= hi + 1e-6, "no label leaves the axis"); if (i) ok(m.at - m.w / 2 - (out[i - 1].at + out[i - 1].w / 2) >= gap - 1e-6 && m.x >= out[i - 1].x, "none lies on another and the order is kept"); });
      const cost = (row) => row.reduce((s, m) => s + m.pull * (m.at - m.x) ** 2, 0), own = cost(out);
      for (let k = 0; k < 40; k++) {
        const row = out.map((m) => ({ ...m, at: m.at + (r() - 0.5) * 8 }));
        if (row.every((m, i) => m.at - m.w / 2 >= lo && m.at + m.w / 2 <= hi && (!i || m.at - m.w / 2 - (row[i - 1].at + row[i - 1].w / 2) >= gap))) ok(cost(row) >= own - 1e-6, "no arrangement near it stands closer to the marks");
      }
    }
    const tight = G.spread([{ x: 50, w: 60, rank: 0, pull: 40, id: "last" }, { x: 60, w: 60, rank: 3, pull: 1, id: "forward" }, { x: 40, w: 60, rank: 1, pull: 1, id: "wall" }], 10, 0, 140);
    eq(tight.map((m) => m.id), ["wall", "last"], "with room for two the least important goes and the last price stays");
  },
};

const base = load();
for (const run of Object.values(BATTERY)) run(base);

const q = (s) => new URLSearchParams(s);
eq(["", "t=NVDA", "t=NVDA&e=2027-01-15&p=1,2,3", "view=draw", "view=nonsense"].map((s) => strategyView(q(s))), Array(5).fill("draw"), "the page opens on Draw");
eq(["view=lab", "t=NVDA&view=lab", "s=custom", "t=NVDA&legs=X@1", "t=NVDA&expiry=2027-01-15", "basis=mid"].map((s) => strategyView(q(s))), Array(6).fill("lab"), "every address the lab has written still opens the lab");
eq([strategyView(null), strategyView(undefined)], ["draw", "draw"], "and no address opens Draw");
eq([viewName(q("t=nvda"), "fx_name=SPY"), viewName(q(""), "a=1; fx_name=SPY; b=2"), viewName(q("t=%3Cscript%3E"), "fx_name=SPY"), viewName(q(""), "fx_name=<b>"), viewName(q(""), "xfx_name=SPY"), viewName(null, null)], ["NVDA", "SPY", "", "", "", ""], "the asked name, else the last one read, else none, and never text that is no symbol");
{
  const html = viewPage({ username: "m", name: 'A"><img src=x>' }), page = viewPage({ username: "m", name: "SYA101" });
  ok(!html.includes("<img") && !/data-t=/.test(html), "a hostile name never reaches the page");
  ok(/id="vwName"[^>]*value="SYA101"/.test(page) && /data-t="SYA101"/.test(page), "a good one does");
  ok((page.match(/<h1/g) || []).length === 1, "one h1");
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  ok(ids.length === new Set(ids).size, "no id twice");
  const asked = new Set(SCRIPTS.flatMap((f) => [...read(f).matchAll(/\$\("(vw\w+)"\)|getElementById\("(vw\w+)"\)/g)].map((m) => m[1] || m[2])));
  eq([...asked].filter((id) => !ids.includes(id) && !["vwOff"].includes(id)), [], "every element the scripts reach for is in the page");
  eq([...page.matchAll(/data-p="(\w+)"/g)].map((m) => m[1]), ["market", "site", "higher", "lower", "quiet", "wild", "report"], "seven presets in one row");
  eq([...page.matchAll(/<script src="\/assets\/js\/([\w.-]+)\?/g)].map((m) => m[1]).filter((f) => /view/.test(f)), ["flows-quant-view.bundle.js", "flows-view-kit.js", "flows-view-stage.js", "flows-view-card.js", "flows-view.js"], "its scripts in the order they stand on each other");
  const lab = FLOWS_PAGES.strategyPage({ username: "m" });
  ok(!/flows-view(?!-tabs\.css)|flows-quant-view/.test(lab) && /flows-view-tabs\.css/.test(lab) && /flows-view-tabs\.css/.test(page) && /id="sgTicker"/.test(lab) && /<input type="hidden" name="view" value="lab">/.test(lab), "the lab loads the switch's own sheet and none of the rest, and its form stays in the lab");
  ok(/id="vwToDraw">Draw<\/a>/.test(lab) && /id="vwToLab" aria-current="page"/.test(lab) && /id="vwToDraw" aria-current="page"/.test(page), "each view names itself in the switch");

  const NOT_WORDS = /[{}<>#=;|]|^\s*$|\.vw|vw-|^[a-z-]+$|rgb|px |aria-|data-|svg|^M\d|\bvw\b|application\/|same-origin|source-over|destination-in|max-age|forced-colors|min-width/;
  const strings = SCRIPTS.flatMap((f) => [...read(f).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1].replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))).filter((s) => /[A-Za-z]{2,} [A-Za-z]/.test(s) && !NOT_WORDS.test(s)));
  const body = page.slice(page.indexOf('<header class="flows-head vw-head"'), page.indexOf("</dialog>", page.indexOf("vwDialog")));
  const shown = [...body.replace(/<[^>]+>/g, "\n").split("\n"), ...[...body.matchAll(/(?:title|aria-label|placeholder)="([^"]+)"/g)].map((m) => m[1])].map((s) => s.replace(/&#39;/g, "'").trim()).filter((s) => /[A-Za-z]{2}/.test(s));
  ok(strings.length > 25 && shown.length > 30, `there is copy to read: ${strings.length} and ${shown.length}`);
  const banned = new RegExp("\\b(?:" + FORECAST_ALT + "|" + MODAL_ALT + "|tape|guarantee\\w*|recommend\\w*|unusual)\\b", "i");
  for (const s of [...strings, ...shown]) {
    ok(!banned.test(s), `no forecast, promise or advice: ${s}`);
    for (const part of s.split(/[.!?] /)) ok(part.trim().split(/\s+/).length <= 14, `at most fourteen words: ${part}`);
    ok(!/\u2014/.test(s) || s.trim() === "\u2014", `no em dash inside prose: ${s}`);
  }
}
for (const file of [...SCRIPTS, CSS, "assets/css/flows-view-tabs.css"]) {
  const s = read(file), literal = /#[0-9a-f]{3,8}\b(?=[;"' ),])|\b(?:rgba?|hsla?|oklch|lab)\(\s*[\d.]/i;
  ok(!literal.test(s), `${file}: no colour literal`);
  ok(!/\/\*|(^|[^:"'\\])\/\/(?!\/)/m.test(s.replace(/"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|\/(?:[^/\\\n]|\\.)+\/[gimsuy]*/g, "")), `${file}: no comment`);
  ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|localStorage|sessionStorage|indexedDB|\.toFixed\(|toLocaleString|Intl\./.test(s), `${file}: text is written as text, nothing is stored, and figures go through the shared formatter`);
}

const KIT = FILES[0], STAGE = FILES[1];
const WRONG = [
  ["prices out of order are read", ["address"], KIT, [["p[0] < p[1] && p[1] < p[2]", "p[0] < p[2]"]]],
  ["a hole in the prices reads as zero", ["address"], KIT, [['(v.trim() === "" ? NaN : Number(v))', "Number(v)"], ["v > 0 && Number.isFinite(v)", "v >= 0 && Number.isFinite(v)"]]],
  ["the address keeps whole dollars", ["address"], KIT, [["UI.F.px(p)", "UI.F.px(p, 0)"]]],
  ["a near certainty is printed as one", ["odds"], KIT, [["v >= 0.995 && v < 1 ? \">99%\" : ", ""]]],
  ["a weekly beats the monthly beside it", ["opening"], KIT, [["(monthly(r.expiry) ? 9 : 0)", "(monthly(r.expiry) ? 0 : 0)"]]],
  ["the page opens on tomorrow's expiry", ["opening"], KIT, [["(r.days < 5 ? 40 : 0)", "(r.days < 5 ? -40 : 0)"]]],
  ["the weakest idea opens", ["opening"], KIT, [["(b.grade || 0) - (a.grade || 0)", "(a.grade || 0) - (b.grade || 0)"]]],
  ["a glide runs past its end", ["motion"], KIT, [["(1 + 1.6 * k * (1 - k))", "(1 - 9 * k * (1 - k))"]]],
  ["a blend is straight in the slopes", ["motion"], KIT, [["sL: Math.exp(Math.log(a.sL) + (Math.log(b.sL) - Math.log(a.sL)) * k)", "sL: a.sL + (b.sL - a.sL) * k"]]],
  ["a lean is read the wrong way", ["motion"], KIT, [["up > low ? 1 : -1", "up > low ? -1 : 1"]]],
  ["one contract is one share", ["payoff"], KIT, [["LOT = 100;", "LOT = 1;"]]],
  ["a put pays like a call", ["payoff"], KIT, [["Math.max(l.K - S, 0)), 0) * LOT", "Math.max(S - l.K, 0)), 0) * LOT"]]],
  ["cancelled strikes stay as corners", ["payoff"], KIT, [[".filter((k) => k.turn !== 0)", ""]]],
  ["a level takes the first flat piece", ["payoff"], KIT, [["(!best || xs[i] - xs[i - 1] > best[1] - best[0])", "!best"]]],
  ["a breakeven says the wrong side", ["payoff"], KIT, [["slopeAt(card, at) > 0 ? 1 : -1", "slopeAt(card, at) > 0 ? -1 : 1"]]],
  ["the glass is water", ["bevel"], STAGE, [["INDEX: 1.5168", "INDEX: 1.333"]]],
  ["the light bends away from the glass", ["bevel"], STAGE, [["Math.asin(Math.sin(tilt) / GLASS.INDEX)", "Math.asin(Math.sin(tilt) / GLASS.INDEX) * 0"]]],
  ["steps of three", ["axis"], STAGE, [["for (const m of [1, 2, 2.5, 5, 10])", "for (const m of [1, 3, 5, 10])"]]],
  ["the payoff has the larger share", ["axis"], STAGE, [["(phone ? 0.34 : 0.36)", "(phone ? 0.6 : 0.6)"]]],
  ["labels may leave the axis", ["labels"], STAGE, [["clamp(b.s / b.w, lo, Math.max(lo, most))", "b.s / b.w"]]],
  ["the last price gives way", ["labels"], STAGE, [["b.rank > a.rank ? b : a", "b.rank < a.rank ? b : a"]]],
  ["labels lie on one another", ["labels"], STAGE, [["run += m.w + gap;", "run += m.w * 0.5;"]]],
  ["a crowd is pushed to one side", ["labels"], STAGE, [["s: a.s + b.s, n: a.n + b.n", "s: a.s + b.s * 0.5, n: a.n + b.n"]]],
];
for (const [name, sections, file, pairs] of WRONG) {
  const mods = load({ [file]: pairs }), held = checks;
  let caught = null;
  for (const s of sections) { try { BATTERY[s](mods); } catch (e) { caught = e; break; } }
  checks = held;
  assert.ok(caught, `the planted build passed: ${name}`);
  assert.ok(caught instanceof assert.AssertionError, `${name} fails by a check, not a crash: ${caught && caught.stack}`);
  planted++;
}
console.log(`flows-view-kit: ${checks} checks, ${planted} planted wrong builds caught`);
