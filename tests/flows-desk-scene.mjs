import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { chromium } from "playwright";
import { bothChain, syxChain, openDesk, REPO } from "./desk-fixtures.mjs";

let checks = 0, planted = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); checks++; };
const SCENE = "assets/js/flows-lux-desk.js", DESK = "assets/js/flows-desk.js";
const SRC = (rel) => fs.readFileSync(new URL(rel, REPO), "utf8");
const patched = (rel, edits, name) => {
  let text = SRC(rel);
  for (const [from, to] of edits) { assert.equal(text.split(from).length - 1, 1, `the planted build "${name}" applies exactly once`); text = text.replace(from, () => to); }
  return text;
};
const part = /^--part=(\d+)\/(\d+)$/.exec(process.argv.find((a) => a.startsWith("--part=")) || "--part=1/1"), at = Number(part[1]), of = Number(part[2]);

function load(text) {
  const box = {};
  vm.createContext(box);
  vm.runInContext(text, box, { filename: SCENE });
  return box.__DeskSceneTest;
}
const plain = (x) => JSON.parse(JSON.stringify(x));

function pureFaults(D) {
  const bad = [], want = (cond, msg) => { if (!cond) bad.push(msg); };
  for (let n = 1; n <= 99; n++) for (const [word, axis] of [["d", 0], ["w", 1]]) {
    const got = D.parseRisk(word + n);
    want(got && got.any === false && got.axis === axis && Math.abs(got.at - n / 100) < 1e-12, `${word}${n} is read as ${JSON.stringify(got)}`);
    want(got && D.riskWord(false, axis, got.at) === word + n, `${word}${n} is written back as ${got && D.riskWord(false, axis, got.at)}`);
  }
  want(D.parseRisk("ANY").any === true && D.riskWord(true, 0, 0.3) === "any", "any risk is a word of its own");
  for (const x of ["", null, undefined, "d0", "d100", "x30", "d-3", "30", "w", "dd30", "d3.5", "d30 "].slice(0, 11)) want(D.parseRisk(x) === null, `${JSON.stringify(x)} is no risk and is read as ${JSON.stringify(D.parseRisk(x))}`);
  const low = { any: false, axis: 0, at: 0.3 }, high = { any: false, axis: 1, at: 0.7 };
  for (const [v, r, w] of [[0.3, low, true], [0.299, low, true], [0.301, low, false], [0, low, true], [0.7, high, true], [0.699, high, false], [0.95, high, true], [null, low, false], [NaN, high, false], [null, { any: true }, true], [0.9, { any: true }, true]]) want(D.within(v, r) === w, `${v} against ${JSON.stringify(r)} is ${D.within(v, r)}`);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) {
    const n = 1 + Math.floor(rnd() * 22), gap = 11 + Math.floor(rnd() * 18), lo = 36, hi = 36 + Math.floor(40 + rnd() * 300), list = Array.from({ length: n }, (_, i) => ({ id: i, y: lo - 20 + rnd() * (hi - lo + 40) }));
    const out = plain(D.lanes(list, gap, lo, hi)), most = Math.max(1, Math.floor((hi - lo) / gap) + 1), ys = out.map((q) => q.y).sort((a, b) => a - b);
    want(out.length === Math.min(n, most), `${out.length} labels are kept of ${n} where ${most} fit`);
    want(ys.every((y, i) => i === 0 || y - ys[i - 1] >= gap - 1e-9), "two labels stand closer than the gap");
    want(ys.every((y) => y >= lo - 1e-9 && y <= hi + 1e-9), "a label stands outside the picture");
    const wanted = out.map((q) => ({ id: q.id, from: Math.max(lo, Math.min(hi, list[q.id].y)), y: q.y })).sort((a, b) => a.from - b.from || a.id - b.id);
    want(wanted.every((q, i) => i === 0 || q.y >= wanted[i - 1].y), "labels change places");
    const free = list.map((q) => Math.max(lo, Math.min(hi, q.y))).sort((a, b) => a - b);
    if (free.every((y, i) => i === 0 || y - free[i - 1] >= gap)) want(out.every((q) => Math.abs(q.y - Math.max(lo, Math.min(hi, list[q.id].y))) < 1e-9), "a label with room is moved");
  }
  const rows = [
    { t: "SYA101", legs: [["C", "S", 100, 1, 1.0, 1.2], ["C", "C", 105, -1, 0.5, 0.6]] },
    { t: "SYA102", legs: [["P", "P", 90, 1, 2.0, 2.1], ["P", "P", 85, -1, 1.0, 1.02]] },
    { t: "SYA103", legs: [["P", "P", 90, 1, 2.0, 2.01], ["P", "P", 85, -1, 0.1, 0.3]] },
    { t: "SYA104", legs: [["C", "C", 90, 1, null, 2.01]] }, { t: 5, legs: [] }, null,
  ];
  const tight = plain(D.tightest(rows));
  want(tight && tight.t === "SYA102" && Math.abs(tight.spread - 0.2 / 4.1) < 1e-12, `the name with the tightest worst leg is ${JSON.stringify(tight)}: SYA102, whose wider leg is 0.10 on 2.05`);
  want(D.tightest([]) === null && D.tightest(null) === null && D.tightest([rows[3]]) === null, "nothing quoted has no tightest name");
  const net = [0.55, null, 0.42, 0.61, NaN, 0.47, 0.72, 0.49, 0.9, 0.66, 0.58, 0.52];
  want(D.reach([0.3, 0.8], 0, 0.3) === 0.3 && D.reach([], 0, 0.3) === 0.3 && D.reach([null, NaN], 1, 0.7) === 0.7 && D.reach([0.1, 0.7], 1, 0.7) === 0.7, "a limit that holds a line, or a desk with none to read, stays where it is");
  want(D.reach(net, 0, 0.3) === 0.7 && D.reach([0.42, 0.44], 0, 0.3) === 0.45 && D.reach([0.35], 0, 0.3) === 0.35 && D.reach([0.999, 0.98], 0, 0.3) === 0.99, "with none inside, the limit is the first step of .05 that holds eight lines, or all of them");
  want(D.reach([0.2, 0.35, 0.41, 0.05], 1, 0.7) === 0.05 && D.reach([0.62, 0.66], 1, 0.7) === 0.6 && D.reach(net.map((v) => (v > 0.6 ? null : v)), 1, 0.7) === 0.4, "and a chance steps down the same way");
  const names = [{ id: 0, top: 0.02 }, { id: 1, top: 0.09 }, { id: 2, top: 0.05 }, { id: 3, top: 0.09 }, { id: 4, top: 0.01 }];
  want(JSON.stringify(D.leaders(names, 2).map((q) => q.id)) === "[1,3]" && JSON.stringify(D.leaders(names, 3).map((q) => q.id)) === "[1,2,3]" && D.leaders(names, 9).length === 5 && D.leaders([], 2).length === 0, "the expiries named are the ones that pay the most, in the order they came: " + JSON.stringify(D.leaders(names, 2)));
  const read = [0.31, 0.12, null, 0.5, 0.3, 0.301, NaN, 0.31], ids = (lim) => D.past(read.map((x, id) => ({ x, id })), lim, (r) => r.x).map((r) => r.id).join();
  want(ids(low) === "5,0,7,3" && ids({ any: false, axis: 1, at: 0.4 }) === "0,7,5,4,1" && ids({ any: true, axis: 0, at: 0.3 }) === "", "the lines past the risk start with the nearest, keep their order on a tie and leave out a line without a reading: " + ids(low) + " and " + ids({ any: false, axis: 1, at: 0.4 }));
  const room = { left: 40, right: 440, top: 26, base: 260 }, spot = (cx, cy, marks) => plain(D.clearest(cx, cy, 100, room, marks));
  const bare = spot(200, 140, []), crowd = spot(200, 140, [[230, 130], [260, 128], [160, 150]]), edge = spot(420, 140, []), left = spot(60, 140, [[120, 130]]);
  want(!bare.flip && bare.y === 132 && crowd.flip && crowd.y === 130 && edge.flip && !left.flip && left.y === 160, "the chosen line's label stands where it covers the fewest lights and inside the picture: " + JSON.stringify([bare, crowd, edge, left].map((q) => [q.flip, q.x, q.y])));
  for (let k = 0; k < 200; k++) {
    const cx = 45 + rnd() * 390, cy = 45 + rnd() * 200, marks = Array.from({ length: 30 }, () => [40 + rnd() * 400, 30 + rnd() * 230]), q = spot(cx, cy, marks), on = marks.filter(([x, y]) => x > q.box[0] && x < q.box[2] && y > q.box[1] && y < q.box[3]).length;
    want(q.box[0] >= 39.9 && q.box[2] <= 440.1, "a label runs out of the picture");
    want(on <= 6, "a label covers " + on + " lights of 30");
  }
  const wall = { right: 440, top: 26, base: 260 }, tag = (x, y, marks, taken = []) => plain(D.beside({ x, y }, 40, wall, marks, taken));
  const alone = tag(200, 140, []), lit = tag(200, 140, [[225, 140]]), both = tag(200, 140, [[225, 140], [230, 128]]), end = tag(420, 140, []), full = tag(200, 140, [], [[205, 128, 300, 150]]), low2 = tag(200, 250, [[225, 250]]);
  want(alone && alone.x === 210 && alone.y === 144 && !alone.flip && lit.y === 135 && both.y === 153 && end.flip && end.x === 410 && full === null && low2.y === 245, "an expiry's name stands at its line's end, steps aside for a light, turns at the edge and is left out where every place is taken: " + JSON.stringify([alone, lit, both, end, full, low2].map((q) => q && [q.flip, q.x, q.y])));
  for (let k = 0; k < 300; k++) {
    const x = 45 + rnd() * 390, y = 45 + rnd() * 205, marks = Array.from({ length: 24 }, () => [40 + rnd() * 400, 30 + rnd() * 230]), other = [60 + rnd() * 300, 40 + rnd() * 200], taken = [[other[0], other[1] - 10, other[0] + 40, other[1] + 2]], q = tag(x, y, marks, taken);
    const boxAt = (dy) => { const l = x + 50 > 440 ? x - 50 : x + 10; return [l, y + dy - 10, l + 40, y + dy + 2]; }, lies = (b) => marks.filter(([a, c]) => a > b[0] - 3 && a < b[2] + 3 && c > b[1] - 3 && c < b[3] + 3).length;
    const clear = (b) => b[1] >= 18 && b[3] <= 260 && !(b[0] < taken[0][2] + 6 && b[2] > taken[0][0] - 6 && b[1] < taken[0][3] + 1 && b[3] > taken[0][1] - 1), places = [4, -5, 13].map(boxAt).filter(clear);
    want(!q === !places.length, "an expiry's name is " + (q ? "drawn where no place is free" : "left out though a place is free"));
    if (q) want(clear(q.box) && lies(q.box) === Math.min(...places.map(lies)), `an expiry's name covers ${lies(q.box)} lights where a free place covers ${Math.min(...places.map(lies))}, or lies over another name`);
  }
  const f = D.linear(0, 0.8, 40, 440);
  want(f(0) === 40 && f(0.8) === 440 && Math.abs(f.inv(240) - 0.4) < 1e-12 && D.linear(1, 1, 5, 9)(3) === 5, "the scale and its inverse");
  return bad;
}

if (at === 1) {
  eq(pureFaults(load(SRC(SCENE))), [], "THE ACCEPTED RISK is read from the address and written back the same for every whole number, a line without a reading is inside no limit, labels keep their order, their distance and the picture's bounds in 400 random worlds, and the name with the tightest quotes is the one whose worst leg is tightest");
  for (const [name, edits] of [
    ["a delta limit that drops the line sitting on it", [["x <= at + 1e-9", "x < at - 1e-9"]]],
    ["a win limit read the wrong way round", [["x >= at - 1e-9", "x <= at + 1e-9"]]],
    ["a missing reading counted as inside", [["if (typeof x !== \"number\" || !Number.isFinite(x)) return false;", "if (typeof x !== \"number\" || !Number.isFinite(x)) return true;"]]],
    ["labels pushed out of the picture", [["    for (let k = out.length - 1; k >= 0; k--) out[k].y = Math.min(out[k].y, k === out.length - 1 ? hi : out[k + 1].y - gap);\n", ""]]],
    ["labels left on top of each other", [["    for (let k = 1; k < out.length; k++) out[k].y = Math.max(out[k].y, out[k - 1].y + gap);\n", ""]]],
    ["the best leg taken for the worst", [["const worst = quoted.length ? Math.max(...quoted)", "const worst = quoted.length ? Math.min(...quoted)"]]],
    ["a limit that reaches past eight lines to the last", [["const at = v[Math.min(few, v.length) - 1];", "const at = v[v.length - 1];"]]],
    ["a limit that stops short of the line it was moved for", [["Math.ceil(at * 20 - 1e-9) / 20", "Math.floor(at * 20 + 1e-9) / 20"]]],
    ["a delta of nought accepted", [["n >= 1 && n <= 99", "n >= 0 && n <= 100"]]],
    ["the expiries that pay the least named", [["sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, most)", "sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, most)"]]],
    ["the lines past the risk listed farthest first", [["filter((q) => q[0] !== null).sort((a, b) => a[0] - b[0]", "filter((q) => q[0] !== null).sort((a, b) => b[0] - a[0]"]]],
    ["a line inside the risk listed as past it", [["&& !within(v, limit) ? Math.abs", "? Math.abs"]]],
    ["a label that stays over the lights", [["fits.map((q, i) => [cost(q), i, q])", "fits.map((q, i) => [0, i, q])"]]],
    ["a label that leaves the picture", [["fits = spots.filter(inside);", "fits = spots;"]]],
    ["an expiry's name left under the lights", [["steps.map((p, i) => [under(p.box, marks), i, p])", "steps.map((p, i) => [0, i, p])"]]],
    ["an expiry's name laid over another", [[" && !taken.some((b) => p.box[0] < b[2] + 6 && p.box[2] > b[0] - 6 && p.box[1] < b[3] + 1 && p.box[3] > b[1] - 1)", ""]]],
  ]) { const bad = pureFaults(load(patched(SCENE, edits, name))); ok(bad.length > 0, `PLANTED WRONG BUILD IS CAUGHT: ${name}`); planted++; }
}

const FACTS = [{ id: "carry.implied", v: 0.08, u: "frac", g: 3 }];
const world = () => ({ SYX101: bothChain("SYX101", { spot: 100, facts: FACTS }), SYX102: bothChain("SYX102", { spot: 52.5, start: 30 }) });
const Q = "?t=SYX101,SYX102&strategy=both";
const DASH = "\u2014", MINUS = "\u2212";
const whole = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");

const read = (page) => page.evaluate(() => {
  const K = window.FlowsUI.deskKit, st = K.st(), v = st.view, line = (r) => ({ k: K.keyOf(r), sym: r.ticker, strike: r.strike, type: r.type, strategy: r.strategy, bid: r.bid, spot: r.__spot, days: r.days, legs: r.__eng ? r.__eng.legs.map((l) => ({ type: l.type, side: l.side, qty: l.qty, delta: l.delta })) : null, popQ: r.__eng ? r.__eng.prob.popQ : null, popP: r.__eng ? r.__eng.prob.popP : null, ev: r.__eng ? r.__eng.ev.p : null, y: r.yieldOnCollateral, ann: r.annualized, collateral: r.collateral, extrinsic: r.extrinsic, grade: r.__eng ? r.__eng.grade : null, held: !!(r.__band && r.__band.band === "dash") });
  const flat = (n) => (n ? n.textContent.replace(/\s+/g, " ").trim() : null), lit = [...document.querySelectorAll("#dkScatter svg g > [fill-opacity]")];
  const seg = document.querySelector("#dkRisk"), box = (n) => { const b = n.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
  return {
    all: v.all.map(line), shown: v.shown.map(line), pick: v.pick ? { k: K.keyOf(v.pick.r), how: v.pick.how } : null,
    say: flat(document.getElementById("dkSay")), facts: Object.fromEntries([...document.querySelectorAll("#dkFacts > div")].map((d) => [flat(d.querySelector("dt")), flat(d.querySelector("dd"))])),
    pairs: Object.fromEntries([...document.querySelectorAll("#dkPairs > div")].map((d) => [flat(d.querySelector("dt")), flat(d.querySelector("dd"))])),
    next: [...document.querySelectorAll("#dkNext .dk-row")].filter((r) => r.getClientRects().length > 0).map((r) => r.dataset.key), nextH: flat(document.querySelector("#dkNext:not([hidden]) .dk-next-h")),
    count: flat(document.getElementById("dkLinesS")), rows: [...document.querySelectorAll("#dkList .dk-row")].map((r) => r.dataset.key), on: [...document.querySelectorAll("#dkList .dk-row[data-on]")].map((r) => r.dataset.key),
    marks: lit.length, off: lit.filter((n) => n.hasAttribute("data-off")).length, front: lit.filter((n) => n.hasAttribute("data-front")).length,
    slider: seg && !seg.hidden ? { text: flat(seg), now: seg.getAttribute("aria-valuenow"), said: seg.getAttribute("aria-valuetext"), box: box(seg) } : null,
    be: [...document.querySelectorAll("#dkPay .po-be")].map(flat), tags: [...document.querySelectorAll("#dkPay .po-tag")].map(flat), odds: [...document.querySelectorAll("#dkPay .po-n")].map(flat), payHead: flat(document.getElementById("dkReadT")), rule: flat(document.getElementById("dkReadS")),
    lab: document.getElementById("dkLab").getAttribute("href"), risk: new URL(location.href).searchParams.get("risk"),
    ends: [...document.querySelectorAll("#dkScatter .dk-end")].map((n) => [flat(n), box(n)]), lines: flat(document.querySelector("#dkList .ui-silent")), quiet: (document.querySelector("#dkList .ui-silent") || { getAttribute: () => null }).getAttribute("aria-label"), retry: !!document.querySelector(".dk-retry"),
  };
});

const net = (r) => (r.legs && !r.held ? Math.abs(r.legs.reduce((d, l) => d + l.side * l.qty * (l.type === "S" ? 1 : l.delta), 0)) : null);
const pct = (v, d) => { const [i, f = ""] = String(+(Math.round(v * 1e9) / 1e7).toPrecision(12)).split("."), scaled = Math.round(Number(i + "." + f) * 10 ** d + 1e-9); return (scaled / 10 ** d).toFixed(d) + "%"; };

function lineFaults(s, r, tag) {
  const bad = [], cc = r.strategy === "cc", word = `${r.sym} ${r.strike} ${cc ? "covered call" : "put"}`, be = cc ? r.spot - r.bid : r.strike - r.bid;
  const win = r.popP === null ? r.popQ : r.popP;
  const want = `${word} earns ${pct(r.y, 2)} on ${cc ? "shares" : "its cash"} in ${r.days} days, ${r.popP === null ? "market" : "model"}-implied win ${Math.round(win * 100)}%.`;
  if (s.say !== want) bad.push(`${tag}: the sentence says "${s.say}" and the line is "${want}"`);
  const deep = Math.max(0, cc ? r.spot - r.strike : r.strike - r.spot) > 0.005, paid = deep ? r.extrinsic : r.bid;
  if (deep ? "Premium" in s.facts : "Time value" in s.facts) bad.push(`${tag}: a line ${deep ? "in" : "out of"} the money names its figure ${Object.keys(s.facts)[0]}`);
  const facts = { [deep ? "Time value" : "Premium"]: "$" + (paid * 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), Average: whole(r.ev), Grade: r.grade + " of 3" };
  for (const [k, v] of Object.entries(facts)) if (s.facts[k] !== v) bad.push(`${tag}: ${k} is ${s.facts[k]}, the line's is ${v}`);
  if (Number(s.facts.Collateral.replace(/[$,]/g, "")) !== Math.round((cc ? r.spot : r.strike) * 1e4) / 100) bad.push(`${tag}: Collateral is ${s.facts.Collateral}`);
  if (!s.pairs.Breakeven.startsWith(be.toFixed(2))) bad.push(`${tag}: Breakeven is ${s.pairs.Breakeven}, the line's is ${be.toFixed(2)}`);
  if (s.be.length !== 1 || Math.abs(Number(s.be[0].replace(/,/g, "")) - be) > 0.0051) bad.push(`${tag}: the picture marks ${s.be.join()} and the line breaks even at ${be.toFixed(2)}`);
  const most = (cc ? r.strike - be : r.bid) * 100;
  if (!s.tags.includes(whole(most))) bad.push(`${tag}: the picture's most is ${s.tags.join(" ")}, the line's is ${whole(most)}`);
  if (!s.odds.includes(Math.round(win * 100) + "%")) bad.push(`${tag}: the picture says ${s.odds.join(" ")} and the sentence ${Math.round(win * 100)}%`);
  if (!s.lab.includes("&basis=natural&legs=") || !s.lab.includes("t=" + r.sym)) bad.push(`${tag}: the way to Strategy is ${s.lab}`);
  if (s.on.length !== 1 || s.on[0] !== r.k) bad.push(`${tag}: the lit row is ${s.on.join()}`);
  return bad;
}

async function open(browser, o = {}) {
  const page = await openDesk(browser, { payloads: o.payloads || world(), query: o.query || Q + "&risk=d30", errors: o.errors || [], viewport: o.viewport || { width: 1440, height: 900 }, touch: o.touch === true, onChain: o.onChain || null, before: o.build ? (p) => p.route(new RegExp("/" + o.build.rel.replace(/[.]/g, "\\.") + "(\\?.*)?$"), (r) => r.fulfill({ contentType: o.build.rel.endsWith(".css") ? "text/css" : "text/javascript", body: o.build.text })) : null });
  if (!o.raw) await page.waitForFunction(() => window.FlowsUI && window.FlowsUI.deskKit && document.querySelectorAll(".desk-chip.is-ok").length === document.querySelectorAll(".desk-chip").length && document.querySelector("#dkScatter svg"), null, { timeout: 45000 });
  await page.waitForTimeout(250);
  return page;
}
const calm = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));

const BLOCKS = {
  async risk(browser, build, errors = []) {
    const bad = [], page = await open(browser, { build, errors });
    try {
      let s = await read(page);
      const inside = (limit) => s.all.filter((r) => net(r) !== null && net(r) <= limit + 1e-9).map((r) => r.k).sort();
      const same = (tag, want, how, every) => { if (JSON.stringify(s.shown.map((r) => r.k).sort()) !== JSON.stringify(want)) bad.push(`${tag}: ${s.shown.length} lines are kept and ${want.length} sit inside`); if (JSON.stringify(s.rows.slice().sort()) !== JSON.stringify(want)) bad.push(`${tag}: the list holds ${s.rows.length}`); if (how && !s.count.endsWith(how)) bad.push(`${tag}: the count says ${s.count}`); const read = s.all.filter((r) => net(r) !== null).length; if (s.marks !== read || s.off !== (every ? 0 : read - want.length)) bad.push(`${tag}: ${s.off} of ${s.marks} lights are dimmed, ${every ? 0 : read - want.length} of ${read} are outside`); };
      if (s.all.length < 60) bad.push(`the world holds ${s.all.length} lines`);
      same("at .30", inside(0.3), `${inside(0.3).length} of ${s.all.length} at .30 delta or less`);
      if (s.ends.length > 2) bad.push(`${s.ends.length} expiries are named over the lights at rest`);
      if (!s.slider || s.slider.text !== "accept .30" || s.slider.now !== "30" || s.slider.said !== ".30 delta or less") bad.push("the mark reads " + JSON.stringify(s.slider));
      if (s.risk !== "d30" && s.risk !== null) bad.push("the address says " + s.risk);
      const seen = s.ends.filter(([, b]) => b[2] > b[0]);
      for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) { const a = seen[i][1], b = seen[j][1]; if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 3) bad.push(`the labels ${seen[i][0]} and ${seen[j][0]} overlap`); }
      await page.locator("#dkRisk").focus();
      for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
      await calm(page);
      s = await read(page);
      same("at .35 by the keys", inside(0.35), "at .35 delta or less");
      if (s.risk !== "d35") bad.push("the address after the keys says " + s.risk);
      await page.keyboard.press("End");
      await calm(page);
      s = await read(page);
      same("at any risk", s.all.map((r) => r.k).sort(), `${s.all.length} lines`, true);
      if (s.risk !== "any" || s.slider.text !== "any risk") bad.push(`any risk reads ${s.slider.text} and the address ${s.risk}`);
      await page.keyboard.press("Home");
      await calm(page);
      s = await read(page);
      if (s.shown.length !== inside(0.01).length || !/^No line on the desk sits at \.01 delta or less\./.test(s.say) || Object.keys(s.pairs).length || Object.keys(s.facts).length) bad.push(`with nothing inside, the desk says "${s.say}" and keeps ${s.shown.length} lines`);
      const few = Array.from({ length: 28 }, (_, i) => i + 2).find((v) => inside(v / 100).length > 0), past = "." + String(few).padStart(2, "0");
      for (let i = 1; i < few; i++) await page.keyboard.press("ArrowRight");
      await calm(page);
      s = await read(page);
      const later = s.all.map((r) => net(r)).filter((q) => q !== null && q > few / 100 + 1e-9).sort((a, b) => a - b);
      if (s.next.length < 2 || s.nextH !== `Next, past ${past} delta` || s.next.some((q, i) => Math.abs(net(s.all.find((r) => r.k === q)) - later[i]) > 1e-12)) bad.push(`with ${s.shown.length} inside ${past}, under the list stand ${s.next.length} lines headed "${s.nextH}", not the nearest past it`);
      const from = await page.locator("#dkRisk").boundingBox(), to = await page.evaluate(() => { const t = [...document.querySelectorAll("#dkScatter svg text")].filter((n) => /^\.\d\d$/.test(n.textContent) && n.getAttribute("text-anchor") === "middle").map((n) => { const b = n.getBoundingClientRect(); return [Number(n.textContent), b.left + b.width / 2]; }), [a, b] = [t[0], t[t.length - 1]]; return a[1] + ((0.45 - a[0]) * (b[1] - a[1])) / (b[0] - a[0]); });
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move((from.x + to) / 2, from.y + 12, { steps: 4 });
      await page.mouse.move(to, from.y + 12, { steps: 4 });
      await page.mouse.up();
      await calm(page);
      s = await read(page);
      if (s.risk !== "d45") bad.push("a drag to .45 leaves the address at " + s.risk);
      same("at .45 by the pointer", inside(0.45), "at .45 delta or less");
      await page.locator("#dkFrontierM .ui-seg-i").nth(1).click();
      await calm(page);
      s = await read(page);
      const chance = s.all.filter((r) => !r.held && r.popQ !== null && r.popQ >= 0.7 - 1e-9).map((r) => r.k).sort();
      same("at a 70% chance", chance, "at a 70% chance or more");
      if (s.risk !== "w70" || s.slider.text !== "at least 70%") bad.push(`the win limit reads ${s.slider.text} and the address ${s.risk}`);
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    await page.close();
    return bad;
  },

  async choice(browser, build, errors = []) {
    const bad = [], page = await open(browser, { build, errors });
    try {
      let s = await read(page);
      const by = s.shown.slice().sort((a, b) => b.ann - a.ann);
      if (s.pick.k !== s.rows[0] || Math.abs(by[0].ann - s.shown.find((r) => r.k === s.rows[0]).ann) > 1e-12) bad.push("the desk does not open on the first line by annualised yield inside the risk");
      bad.push(...lineFaults(s, s.shown.find((r) => r.k === s.pick.k), "the first line"));
      if (s.rule !== "first by annualised yield") bad.push("its rule reads " + s.rule);
      const itm = s.shown.find((r) => r.strategy === "cc" && r.strike < r.spot && r.k !== s.pick.k && r.sym === "SYX101");
      const go = (k) => page.evaluate((key) => document.querySelector(`#dkList .dk-row[data-key="${CSS.escape(key)}"] .dk-go`).click(), k);
      await go(itm.k);
      await calm(page);
      s = await read(page);
      bad.push(...lineFaults(s, itm, "an in-the-money covered call"));
      if (s.rule !== "your pick" || s.pick.how !== "pick") bad.push("a chosen line's rule reads " + s.rule);
      await go(itm.k);
      await calm(page);
      s = await read(page);
      if (s.pick.k !== s.rows[0] || s.pick.how !== "rank") bad.push("choosing the same line again does not let it go");
      await page.locator("#dkScatter .tl-scrub").focus();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await calm(page);
      s = await read(page);
      const far = s.all.filter((r) => net(r) !== null).sort((a, b) => net(b) - net(a))[0];
      if (s.pick.how !== "pick" || Math.abs(net(s.all.find((r) => r.k === s.pick.k)) - net(far)) > 1e-9) bad.push("the picture's last light from the keyboard is not the line of the most delta");
      if (s.risk !== "d30" && s.risk !== null) bad.push("choosing a line outside the risk moves the risk");
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    await page.close();
    return bad;
  },

  async cash(browser, build, errors = []) {
    const bad = [], bp = 250000, page = await open(browser, { build, errors, query: Q + "&risk=d30&bp=" + bp });
    try {
      const s = await read(page);
      let best = null;
      for (const r of s.shown) {
        const collC = Math.round(r.collateral * 100), n = Math.floor((bp * 100) / collC), timeC = n * Math.round(r.extrinsic * 1e4), usedC = n * collC;
        if (n > 0 && timeC > 0 && (!best || timeC > best.timeC || (timeC === best.timeC && usedC < best.usedC))) best = { r, n, timeC, usedC };
      }
      if (s.pick.k !== best.r.k || s.pick.how !== "cash") bad.push(`on $250,000 the desk names ${s.pick.k} (${s.pick.how}) and ${best.r.k} earns the most, $${best.timeC / 100}`);
      if (s.rule !== "earns the most on $250,000") bad.push("its rule reads " + s.rule);
      bad.push(...lineFaults(s, best.r, "the best line for the balance"));
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    await page.close();
    return bad;
  },

  async reads(browser, build, errors = []) {
    const bad = [];
    let fail = true;
    const page = await open(browser, { build, errors, raw: true, payloads: { SYX101: world().SYX101 }, query: "?t=SYX101&strategy=both&risk=d30", onChain: async (route) => { if (!fail) return false; await route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"chain_upstream","message":"x"}}' }); return true; } });
    try {
      await page.waitForSelector(".desk-chip.is-error", { timeout: 20000 });
      await calm(page);
      let s = await read(page);
      if (s.say !== "The option chain of SYX101 did not come back: the feed did not answer. Retry" || !s.retry) bad.push(`a failed read says "${s.say}"`);
      if (!/^Unavailable/.test(s.quiet || "")) bad.push(`and the list says ${s.quiet}`);
      fail = false;
      await page.locator(".dk-retry").click();
      await page.waitForSelector(".desk-chip.is-ok", { timeout: 20000 }).catch(() => {});
      await calm(page);
      s = await read(page);
      if (!s.pick) bad.push("Retry brings nothing");
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    await page.close();
    let release;
    const held = new Promise((r) => { release = r; }), slow = await open(browser, { build, errors, raw: true, payloads: { SYX101: world().SYX101 }, query: "?t=SYX101&strategy=both&risk=d30", onChain: async () => { await held; return false; } });
    try {
      await slow.waitForFunction(() => window.FlowsUI && window.FlowsUI.deskKit, null, { timeout: 20000 });
      await calm(slow);
      const s = await read(slow);
      if (!/^Reading the option chain of SYX101/.test(s.say)) bad.push(`while the chain is on its way the desk says "${s.say}"`);
      if (!/^Pending/.test(s.quiet || "")) bad.push(`and the list says ${s.quiet}`);
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    release();
    await slow.close();
    return bad;
  },

  async unset(browser, build, errors = []) {
    const deep = bothChain("SYX101", { spot: 100, facts: FACTS, steps: [0.88, 0.92, 1.02, 1.05, 1.08, 1.12] });
    const sold = (q) => ({ ...deep, rows: deep.rows.filter((r) => (q.get("strategy") === "cc" ? r.type === "C" && r.strike > 100 : r.type === "P")) });
    const bad = [], page = await open(browser, { build, errors, payloads: { SYX101: sold }, query: "?t=SYX101&strategy=cc&risk=unset" });
    try {
      await calm(page);
      let s = await read(page);
      const at = (l) => Number(l.slider.text.replace("accept ", "")), kept = s.all.filter((r) => net(r) !== null && net(r) <= at(s) + 1e-9), least = Math.min(...s.all.map(net).filter((v) => v !== null));
      if (!(least > 0.3)) bad.push(`the world's covered calls start at ${least}, inside the usual limit, so nothing is asked of the desk`);
      if (!s.pick || !s.shown.length || s.shown.length !== kept.length || !(kept.length >= Math.min(8, s.all.length)) || !/ earns /.test(s.say)) bad.push(`with no risk in the address the desk opens on "${s.say}" and keeps ${s.shown.length} of ${s.all.length}`);
      if (!s.count.endsWith(`at ${s.slider.text.replace("accept ", "")} delta or less`)) bad.push("the count says " + s.count);
      if (s.risk !== null) bad.push("a limit the reader never set is written in the address as " + s.risk);
      await page.locator("#dkSide .ui-seg-i, .dk-side .ui-seg-i, .ui-seg-i").filter({ hasText: /^Puts$/ }).first().click();
      await page.waitForFunction(() => window.FlowsUI.deskKit.st().side === "csp" && document.querySelectorAll("#dkList .dk-row[data-strategy='csp']").length > 0, null, { timeout: 30000 });
      await calm(page);
      s = await read(page);
      if (s.slider.text !== "accept .30") bad.push(`on puts the mark still reads ${s.slider.text}`);
      await page.locator("#dkRisk").focus();
      await page.keyboard.press("Home");
      await calm(page);
      s = await read(page);
      if (s.risk !== "d1" || s.shown.length || !/^No line on the desk sits at \.01 delta or less\./.test(s.say)) bad.push(`a limit the reader set is moved: ${s.risk}, "${s.say}"`);
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    await page.close();
    return bad;
  },

  async short(browser, build, errors = []) {
    const bad = [], page = await open(browser, { build, errors, payloads: { SYX101: syxChain("SYX101", { spot: 100 }) }, query: "?t=SYX101&strategy=sc&risk=d30" });
    try {
      await page.waitForFunction(() => document.querySelectorAll("#dkList .dk-row[data-strategy='sc']").length > 0, null, { timeout: 30000 });
      await calm(page);
      const s = await page.evaluate(() => { const K = window.FlowsUI.deskKit, v = K.st().view, r = v.pick.r, sc = r.__sc; return { all: v.all.map((x) => (x.__sc && x.__sc.eng ? Math.abs(x.__sc.netDelta) : null)), shown: v.shown.length, say: document.getElementById("dkSay").textContent, bid: r.bid, strike: r.strike, one: sc.m1C, tv: sc.tvC, be: [...document.querySelectorAll("#dkPay .po-be")].map((n) => n.textContent), tags: [...document.querySelectorAll("#dkPay .po-tag")].map((n) => n.textContent), pair: [...document.querySelectorAll("#dkPairs > div")].map((d) => d.textContent), spot: r.__spot, iv: sc.eng.legs[0].iv, T: sc.eng.T }; });
      const kept = s.all.filter((d) => d !== null && d <= 0.3 + 1e-9).length;
      if (s.shown !== kept || kept === 0 || kept === s.all.length) bad.push(`${s.shown} short calls are kept and ${kept} of ${s.all.length} sit inside`);
      if (!s.say.startsWith(`SYX101 ${s.strike} short call earns ${pct(s.tv / s.one, 2)} on its collateral in `)) bad.push(`the sentence says "${s.say}"`);
      if (s.be.length !== 1 || Math.abs(Number(s.be[0]) - (s.strike + s.bid)) > 0.0051) bad.push(`the picture breaks even at ${s.be.join()} and the call at ${(s.strike + s.bid).toFixed(2)}`);
      if (!s.tags.includes("no floor")) bad.push("an uncovered call's loss has a floor: " + s.tags.join(" "));
      const sd = Math.log((s.strike + s.bid) / s.spot) / (s.iv * Math.sqrt(s.T)), far = /^Breakeven[\d,]+\.\d\d(\d+\.\d\d) SD away$/.exec(s.pair.find((t) => t.startsWith("Breakeven")) || "");
      if (!far || !(Math.abs(Number(far[1]) - sd) <= 0.0101)) bad.push(`its breakeven is ${sd.toFixed(2)} standard deviations away and the desk says ${far && far[1]}`);
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    await page.close();
    return bad;
  },

  async finger(browser, build, errors = []) {
    const bad = [], page = await open(browser, { build, errors, touch: true, viewport: { width: 390, height: 844 }, payloads: { SYX101: syxChain("SYX101", { spot: 100 }) }, query: "?t=SYX101&strategy=sc&risk=d30" });
    try {
      await page.waitForSelector("#dkTerms:not([hidden])", { timeout: 30000 });
      await calm(page);
      const s = await page.evaluate(() => { const n = document.getElementById("dkTerms"), c = getComputedStyle(n, "::before"), b = n.getBoundingClientRect(), y = b.top + b.height / 2, hit = (dy) => { const e = document.elementFromPoint(b.left + 30, y + dy); return !!e && n.contains(e); }; return { coarse: matchMedia("(pointer: coarse)").matches, word: c.content, place: c.position, over: hit(-18), under: hit(18) }; });
      if (!s.coarse) bad.push("the page was not opened with a finger");
      if (s.word !== '"Terms: "' || s.place !== "static") bad.push(`the terms control reads ${s.word}, ${s.place}`);
      if (!s.over || !s.under) bad.push("the terms control is under 36 px tall to a finger");
    } catch (e) { bad.push("stopped: " + String(e.message).split("\n")[0]); }
    await page.close();
    return bad;
  },
};

const MUT = [
  ["finger", "a terms control that loses its word under a finger", "assets/css/flows-desk.css", [["  .flows-body[data-lux] .dk .dk-terms::before { content: \"Terms: \"; position: static; }\n", ""]]],
  ["finger", "a terms control that cuts its own touch area", "assets/css/flows-desk.css", [["max-width: none; overflow: visible;", "max-width: none; overflow: hidden;"]]],
  ["risk", "a list that ignores the accepted risk", DESK, [["v.shown = v.all.filter(inRisk);", "v.shown = v.all;"]]],
  ["risk", "a drag that is never written down", DESK, [["n.classList.remove(\"is-drag\"); setRisk(from(e), true); };", "n.classList.remove(\"is-drag\"); setRisk(from(e), false); };"]]],
  ["risk", "lights outside the risk left at full strength", SCENE, [["      if (off) m.setAttribute(\"data-off\", \"\");\n", ""]]],
  ["risk", "a win chance read off the model instead of the options", DESK, [["return dc ? dc.risk(r, axis) : axis === 0 ? netOf(r) : popQ(r); };", "return dc ? dc.risk(r, axis) : axis === 0 ? netOf(r) : popP(r); };"]]],
  ["risk", "the lines inside the risk repeated under the list", DESK, [["DS.past(view.all, limitNow(), riskX)", "view.shown"]]],
  ["risk", "every expiry named over the lights", SCENE, [["> 1), 2), 15,", "> 1), 99), 15,"]]],
  ["short", "a short call's distance measured in a year's volatility", "assets/js/flows-desk-calls.js", [["Math.log(to / r.__spot) / (iv * Math.sqrt(T)) : null;", "Math.log(to / r.__spot) / iv : null;"]]],
  ["choice", "an in-the-money bid called income", DESK, [["itm > 0 ? [\"Time value\"", "false ? [\"Time value\""]]],
  ["unset", "a desk that opens on nothing when no line is inside the usual limit", DESK, [["    if (!ownRisk) limit[axis] = DS.reach(v.all.map(riskX), axis, LIMIT[axis]);\n", ""]]],
  ["unset", "a limit that moves although the reader set it", DESK, [["    if (!ownRisk) limit[axis] =", "    limit[axis] ="]]],
  ["choice", "a sentence that counts in-the-money value as income", DESK, [["return { y: isNum(r.yieldOnCollateral), win: popQ(r)", "return { y: pc.premiumC / pc.collateralC, win: popQ(r)"]]],
  ["choice", "a picture that breaks even where the engine's dividend puts it", DESK, [["be: plain.breakevens,", "be: e.breakevens,"]]],
  ["choice", "a chosen line that cannot be let go", DESK, [["picked = picked === k ? null : k;", "picked = k;"]]],
  ["choice", "a choice that leaves the list's lit row behind", DESK, [["    markPick();\n    paintLead();\n    paintRead();\n    renderPlan(view.shown);", "    paintLead();\n    paintRead();\n    renderPlan(view.shown);"]]],
  ["cash", "a balance that does not change which line is named", DESK, [["const best = buyingPower === null ? null : bestLine(v.shown);", "const best = null;"]]],
  ["cash", "the best line picked by cash in", DESK, [["z.affordable && z.timeValueC > 0 && (!best || betterDeployment(z, best.__sizing))", "z.affordable && (!best || z.collectible > best.__sizing.collectible)"]]],
  ["reads", "a Retry that does nothing", DESK, [["onclick: () => runPool(failed, {}) }, \"Retry\")", "onclick: () => {} }, \"Retry\")"]]],
  ["reads", "a desk that calls a read still on its way quiet", DESK, [["const waiting = () => inflight > 0 || [...book.values()].some((e) => e.selected && (e.state === \"idle\" || e.state === \"loading\"));", "const waiting = () => false;"]]],
  ["short", "a short call's breakeven under its strike", DESK, [["l.side * l.qty * (l.type === \"S\" ? r.__spot : r.bid), 0) * LOT;", "l.side * l.qty * (l.type === \"S\" ? r.__spot : -r.bid), 0) * LOT;"]]],
];

const only = process.env.SCENE_BLOCK ? new Set(process.env.SCENE_BLOCK.split(",")) : null, names = Object.keys(BLOCKS);
const browser = await chromium.launch();
try {
  for (const [i, name] of names.entries()) {
    if ((only && !only.has(name)) || i % of !== at - 1) continue;
    const errors = [], bad = await BLOCKS[name](browser, null, errors);
    eq(bad, [], `THE DESK, ${name}: ${{ risk: "the list, the lights, the count and the address hold exactly the lines inside the accepted delta or chance, by the keys and by the pointer", choice: "the sentence, the figures, the picture and the lit row are one line, the first inside the risk or the reader's own", cash: "with a balance the line named is the one whose time value earns the most on it", reads: "a failed read says so with a Retry that works, and one on its way is never called quiet", short: "a short call is named, limited and drawn by the same rules", unset: "with no line inside the usual limit and none set by the reader, the desk opens on the nearest eight and says the limit it took", finger: "under a finger the terms control keeps its word and a full target" }[name]}`);
    eq(errors, [], `${name}: no page error`);
    for (const [, what, rel, edits] of MUT.filter((m) => m[0] === name)) {
      const caught = await BLOCKS[name](browser, { rel, text: patched(rel, edits, what) });
      ok(caught.length > 0, `PLANTED WRONG BUILD IS CAUGHT: ${what}`);
      if (process.env.SHOW) console.log(`  ${what}: ${caught.slice(0, 2).join("; ")}`);
      planted++;
    }
  }
  console.log(`✓ flows-desk-scene${of > 1 ? ` (part ${at} of ${of})` : ""}: ${checks} assertions; ${planted} planted wrong builds`);
} finally {
  await browser.close();
}
