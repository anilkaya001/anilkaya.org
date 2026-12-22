import { buildMarketDossier, marketIndex } from "../shared/flows-market-dossier.js";
import { TELL, companions, covers, itemOf, marketFallback, pictureOf, watchList } from "../shared/flows-market-reading.js";
import { heldTensions, heldThemes, marketReader } from "../shared/flows-market-themes.js";
import { addSessions } from "../shared/flows-calendar.js";
import { mulberry32 } from "../shared/flows-stats.js";
import { bootLux } from "./lib/lux-boot.mjs";
import { WORLDS, marketWorld } from "./lib/market-worlds.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };

const FILE = "flows-market-art.js", SIZES = [[254, 0], [308, 60], [350, 78], [432, 140]];
const MORE = [{ seed: 7, index: -1.4, up: 0.31, tide: 0.12, iv: 1.8, ivUp: 0.77, funds: { SPY: { sum: -2.41e10, z: -3.4, last: -2.2e9 }, QQQ: { sum: 3.1e9, n: 80 }, IWM: { sum: 0, z: 0.4, last: null } } }, { seed: 9, index: 0.7, small: -0.9, up: 0.58, tide: 0.86, iv: -0.9, ivUp: 0.31, realised: 0.09 },
  { seed: 31, index: 1.4, up: 0.66, tide: 0.7, sectors: { Technology: { move: 0.024, net: -1.4e8 }, Energy: { move: -0.012, net: 3e7 } } },
  { seed: 33, index: 1.2, up: 0.64, tide: 0.6, gamma: { at: 3e9, flip: 0.994 }, sectors: { Technology: { move: 0.036, net: 2e8, gross: 9e8 }, Energy: { move: 0.026, net: -1.8e8, gross: 9e8 } } },
  { seed: 35, index: -1.2, up: 0.36, tide: 0.4, gamma: { at: -3e9, flip: 1.006 }, sectors: { Technology: { move: -0.036, net: -2e8, gross: 9e8 }, Energy: { move: -0.026, net: 1.8e8, gross: 9e8 } } }];
const rand = mulberry32(5), SECTOR = ["Technology", "Energy", "Healthcare", "Industrials"], ANY = Array.from({ length: 26 }, (_, i) => {
  const s = SECTOR[i % 4], way = rand() < 0.5 ? -1 : 1, r = (a, b) => a + rand() * (b - a);
  return { seed: 200 + i, index: r(-2.4, 2.4), small: r(-1.6, 1.6), up: r(0.18, 0.85), tide: r(0.02, 0.98), iv: r(-2.4, 2.4), realised: r(0.08, 0.34), big: i % 3 ? undefined : { move: 0.05 * way, cap: 0.2 }, funds: { SPY: { sum: way * 2e10, below: r(0, 1), last: 1e9 }, QQQ: { sum: 3e9, below: r(0, 1) } }, sectors: { [s]: { move: 0.022 * way, net: -way * 1.6e8, gross: 9e8 } }, rates: { ZN: r(-1, 1), CL: 4 * way, GC: r(-2, 2) } };
});
const nights = (session, way) => ({ hist: { d: Array.from({ length: 30 }, (_, i) => addSessions(session, i - 30)), flag5: Array.from({ length: 30 }, (_, i) => 500 + way * (300 + 4 * i)) } });
const WORLD = [...Object.values(WORLDS).map((w) => w.spec), ...MORE, ...ANY].map((spec, i) => { const w = marketWorld(spec), d = buildMarketDossier({ ...w.input, prior: i % 5 === 0 ? nights(w.session, i % 2 ? 1 : -1) : null }, { session: w.session }), index = marketIndex(d); return { name: "seed " + (spec.seed ?? 0) + " index " + (spec.index ?? 0).toFixed(1), d, facts: Object.fromEntries(index), items: itemsOf(d, index) }; });
function itemsOf(d, index) {
  const g = marketReader(d), says = [];
  for (const tell of Object.values(TELL)) for (const o of [{}, { alone: true }, { told: true }, { proof: true }]) { const line = tell(g, o); if (line) says.push([line.say, line.cites || [], line.pic]); }
  const held = heldThemes(d, g);
  for (const t of held) for (const x of heldTensions(d, [t.code], g)) says.push([[x.raw], x.ids, null]);
  for (const x of watchList(g)) says.push([[x.raw], [], null]);
  return says.flatMap(([say, cites, pic]) => { const { item } = itemOf(say, d, index, { cites, pic }); return item ? [item] : []; });
}

const nums = (text) => (String(text).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
const walk = (n, f) => { for (const k of n.kids) if (k.tag !== "#text") { f(k); walk(k, f); } };
const all = (svg, test) => { const out = []; walk(svg, (n) => { if (test(n)) out.push(n); }); return out; };
const has = (n, id) => (n.getAttribute("data-f") || "").split(" ").includes(id);
const groupsOf = (svg, id) => all(svg, (n) => n.tag === "g" && has(n, id));
const at = (n, k) => Number(n.getAttribute(k));
const ends = (d) => { const p = nums(d.replace(/[A-Za-z]/g, " ")); return { p, first: p[0], last: p[p.length - 1] }; };
const fitLine = (pts) => { const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n, sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), b = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / sxx; return (x) => my + b * (x - mx); };
const anchors = (d) => { const out = [], cs = d.match(/[MCHVLZ][^MCHVLZ]*/g) || []; for (const c of cs) { const v = nums(c); if (c[0] === "M") out.push([v[0], v[1]]); else if (c[0] === "C") for (let i = 0; i + 5 < v.length; i += 6) out.push([v[i + 4], v[i + 5]]); else if (c[0] === "L") out.push([v[0], v[1]]); else break; } return out; };
const near = (a, b, tol = 0.35) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const dots = (g) => all(g, (n) => n.tag === "circle" && !/lx-halo/.test(n.className)).concat(g.tag === "circle" ? [g] : []);
const strokes = (g) => all(g, (n) => n.tag === "path" && !/lx-halo/.test(n.className));
const yearBars = (svg, values) => { const bars = svg.querySelectorAll(".mr-rest").flatMap((n) => (n.getAttribute("d").match(/M[^M]+/g) || []).map(nums)).sort((a, b) => a[0] - b[0]), own = values.slice(0, -1).filter((v) => v !== 0); return { whole: bars.length === own.length && svg.querySelectorAll(".mr-rest").length === 2, y: fitLine(bars.map((p, i) => [own[i], p[2]])), sides: bars.every((p, i) => Math.sign(p[1] - p[2]) === Math.sign(own[i]) || Math.abs(p[1] - p[2]) < 0.2) }; };
const inYear = (b, svg, id, rungs, v) => {
  const g = groupsOf(svg, id)[0], [ladder, lit] = strokes(g), xs = ladder.getAttribute("d").match(/M[^M]+/g).map((q) => nums(q)[0]), x = nums(lit.getAttribute("d"))[0], lo = Math.min(rungs[0], v), hi = Math.max(rungs[rungs.length - 1], v), to = (q) => (q - lo) / (hi - lo), x0 = xs[0] - ((xs[20] - xs[0]) / (to(rungs[20]) - to(rungs[0]))) * to(rungs[0]), span = (xs[20] - xs[0]) / (to(rungs[20]) - to(rungs[0]));
  b(xs.length === 21 && xs.every((q, i) => near(q, x0 + span * to(rungs[i]), 0.3)) && near(x, x0 + span * to(v), 0.3), id + ": TODAY STANDS AMONG THE DAYS OF ITS YEAR, on one scale with them");
};

const HEAR = Object.freeze({
  index(b, svg, art, f, W, H, ids, F) {
    const { whole, y, sides } = yearBars(svg, art.index.bp);
    b(whole && sides, "every day of the year has its bar, up days above the line and down days below");
    for (const [id, key] of [["index.day", "index.day"], ["index.spyDay", "index.spyDay"], ["index.smallDay", "index.smallDay"]]) {
      if (!f[id]) continue;
      const g = groupsOf(svg, id)[0], ys = strokes(g).flatMap((n) => nums(n.getAttribute("d")));
      b(ys.some((v) => near(v, y(1e4 * f[key].v), 0.6)), id + " stands at its own height among the year's days");
      const word = id === "index.spyDay" ? "SPY " : id === "index.smallDay" ? "IWM " : "Nasdaq 100 ";
      b(all(g, (n) => n.tag === "text").some((n) => n.textContent === word + f[key].display), id + " IS NAMED and printed as the sentence prints it");
    }
    if (f["index.times"]) { const usual = Math.abs(1e4 * Math.log(1 + F["index.day"].v)) / f["index.times"].v, ys = nums(strokes(groupsOf(svg, "index.times")[0])[0].getAttribute("d")); b(near(ys[1], y(usual), 0.6) && near(ys[4], y(-usual), 0.6), "the usual day's two lines stand at the usual day"); }
  },
  tide(b, svg, art, f, W, H, ids, F) {
    const { whole, y, sides } = yearBars(svg, art.tide.year), g = groupsOf(svg, "tide.net")[0];
    b(whole && sides, "every session of the year has its bar, calls above the line and puts below");
    if (g) b(strokes(g).some((n) => near(ends(n.getAttribute("d")).last, y(f["tide.net"].v / 1e6), 0.6)), "the session's bar ends at its net premium");
    if (f["tide.year"]) b(near(nums(strokes(groupsOf(svg, "tide.year")[0])[0].getAttribute("d"))[1], y(F["tide.net"].v / 1e6), 0.6), "the percentile's line stands at the session's level");
  },
  path(b, svg, art, f, W, H, ids, F) {
    const line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), pts = art.tide.path, y = fitLine(line.map((p, i) => [i === pts.length - 1 ? F["tide.net"].v / 1e6 : pts[i][1], p[1]])), end = f["tide.net"] ? dots(groupsOf(svg, "tide.net")[0])[0] : null;
    if (end) b(near(at(end, "cy"), y(f["tide.net"].v / 1e6)) && near(at(end, "cx"), line[line.length - 1][0]), "the path ends at the net premium");
    for (const id of ["tide.low", "tide.high"]) if (f[id]) b(near(at(dots(groupsOf(svg, id)[0])[0], "cy"), y(f[id].v / 1e6), 0.6), id + " stands at its own height");
    b(line.every((p, i) => near(p[0] / line[line.length - 1][0], pts[i][0] / pts[pts.length - 1][0], 0.01)), "minutes run evenly along the path");
    void W;
  },
  breadth(b, svg, art, f, W) {
    const line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), y = fitLine(line.map((p, i) => [art.breadth.bp[i], p[1]]));
    b(line.every((p, i) => near(p[1], y(art.breadth.bp[i]), 0.3)), "the curve is the stocks' days on one scale");
    if (f["breadth.up"]) { const p = nums(strokes(groupsOf(svg, "breadth.up")[0])[0].getAttribute("d")); b(near((p[2] - p[0]) / W, f["breadth.up"].v, 0.004) && near(p[2], W), "the lit stretch is the share that rose, at the right"); }
    if (f["breadth.down"]) { const p = nums(strokes(groupsOf(svg, "breadth.down")[0])[0].getAttribute("d")); b(near((p[2] - p[0]) / W, f["breadth.down"].v, 0.004) && near(p[0], 0), "the share that fell, at the left"); }
    for (const id of ["breadth.equal", "index.day"]) if (f[id]) b(near(at(dots(groupsOf(svg, id)[0])[0], "cy"), y(1e4 * f[id].v), 0.6), id + " stands at its own height");
    if (f["breadth.wider"]) inYear(b, svg, "breadth.wider", art.breadth.year, 1000 * art.breadth.up);
  },
  five(b, svg, art, f, W, H, ids, F) {
    const cells = svg.querySelectorAll(".mr-cell"), ticks = svg.querySelectorAll(".mr-tick").map((n) => nums(n.getAttribute("d"))[0]), rows = art.five.rows, alone = !ids.includes("breadth.five"), chance = (F[alone ? "breadth.leadChance" : "breadth.fiveChance"] || { v: alone ? undefined : art.five.mid }).v;
    const own = rows.slice(0, alone ? 1 : 5).map((r, i) => (i === 0 && F["breadth.leadShare"] ? F["breadth.leadShare"].v : r[1])), sum = own.reduce((n, v) => n + v, 0), most = Math.max(1, sum);
    b(cells.length === own.length + (chance === undefined ? 0 : 1) && own.every((v, i) => near(at(cells[i], "width") + 1.5, (v / most) * W, 0.4) || v * W < 3), "each segment is its name's share");
    b(near(ticks[0] / W, sum / most, 0.006), alone ? "one name's strip ends at its share" : "the five names' strip ends at theirs");
    if (chance !== undefined) b(near(ticks[1] / W, chance, 0.004) && all(svg, (n) => n.tag === "text").some((n) => / by chance$/.test(n.textContent)), "WHAT CHANCE GIVES STANDS UNDER IT, on the same scale");
  },
  iv(b, svg, art, f, W) {
    const line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), y = fitLine(line.map((p, i) => [art.iv.pts[i], p[1]]));
    if (f["vol.median"]) { const c = dots(groupsOf(svg, "vol.median")[0])[0]; b(near(at(c, "cy"), y(10 * f["vol.median"].v), 0.6) && near(at(c, "cx"), W / 2), "the median stands in the middle at its own height"); }
    if (f["vol.usual"]) { const p = nums(strokes(groupsOf(svg, "vol.usual")[0])[0].getAttribute("d")); b(near(p[1], y(10 * f["vol.usual"].v), 0.6) && near(p[0] + p[2] / 2, W / 2, 0.6), "WHAT SUCH A DAY USUALLY BRINGS stands beside it on the same scale"); }
    if (f["vol.up"]) { const p = nums(strokes(groupsOf(svg, "vol.up")[0])[0].getAttribute("d")); b(near((p[2] - p[0]) / W, f["vol.up"].v, 0.004), "the share whose volatility rose"); }
  },
  term(b, svg, art, f, W) {
    const row = art.term[0], line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), y = fitLine(line.map((p, i) => [row.iv[i], p[1]])), x = fitLine(line.map((p, i) => [Math.log(row.x[i]), p[0]]));
    if (f["vol.spy"]) { const c = dots(groupsOf(svg, "vol.spy")[0])[0]; b(near(at(c, "cy"), y(1000 * f["vol.spy"].v), 0.8) && near(at(c, "cx"), x(Math.log(30)), 0.8), "SPY's month stands on its curve"); }
    if (f["vol.past"]) b(near(nums(svg.querySelectorAll(".mr-dash")[0].getAttribute("d"))[1], y(1000 * f["vol.past"].v), 0.8), "what the month realised is a line on the same scale");
    void W;
  },
  gamma(b, svg, art, f, W) {
    const row = art.gamma.find((r) => r.t === "SPY"), x = (v) => ((v - row.x[0]) / (row.x[row.x.length - 1] - row.x[0])) * W, line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), y = fitLine(line.map((p, i) => [row.g[i], p[1]]));
    if (f["dealers.spyFlip"]) b(near(nums(svg.querySelectorAll(".mr-flip")[0].getAttribute("d"))[0], x(f["dealers.spyFlip"].v), 0.6) && near(nums(svg.querySelectorAll(".mr-flip")[0].getAttribute("d"))[1] + 6, y(0), 0.6), "the flip stands at its price, on the line where gamma is nothing");
    if (f["dealers.spyGamma"]) { const c = dots(groupsOf(svg, "dealers.spyGamma")[0])[0]; b(near(at(c, "cx"), x(row.px), 0.6), "the book is read at the price"); b(f["dealers.spyGamma"].v > 0 ? at(c, "cy") < y(0) : at(c, "cy") > y(0), "long gamma above the line, short below"); }
    if (f["dealers.spyBefore"] && typeof row.was === "number" && row.was > row.x[0] && row.was < row.x[row.x.length - 1]) { const c = dots(groupsOf(svg, "dealers.spyBefore")[0])[0]; b(near(at(c, "cx"), x(row.was), 0.6) && near(at(c, "cy"), y(f["dealers.spyBefore"].v / 1e6), 1), "THE PREVIOUS CLOSE'S BOOK stands at that close"); }
  },
  sectors(b, svg, art, f, W, H, ids, F) {
    const rows = art.sectors, step = W / rows.length, found = (id) => rows.findIndex((r) => r[0] === f[id].v), paired = ["sectors.turnNet", "sectors.turnSame"].some((id) => ids.includes(id)) && rows.some((r) => r[2] !== null);
    const bars = all(svg, (n) => n.tag === "path" && n.className === "mr-dimbar").map((n) => nums(n.getAttribute("d"))), lanes = [...new Set(bars.map((p) => p[1]))].sort((p, q) => p - q), inLane = (k) => bars.filter((p) => p[1] === lanes[k]).sort((p, q) => p[0] - q[0]);
    const scaled = (k, col) => { const own = inLane(k), of = own.map((p) => [rows[Math.floor(p[0] / step)][col], p[1] - p[2]]), top = of.reduce((q, r) => (Math.abs(r[0]) > Math.abs(q[0]) ? r : q)), unit = top[1] / top[0]; return of.every(([v, h]) => Math.abs(h - v * unit) <= 0.12 + (col === 1 ? 1 : 0.02) * Math.abs(unit) + Math.abs(v * unit) * 0.004) && unit > 0; };
    b(lanes.length === (paired ? 2 : 1) && inLane(0).length === rows.length && inLane(0).every((p, i) => near(p[0], step * (i + 0.5))) && scaled(0, 1), "ELEVEN SECTORS ON ONE SCALE, best to worst");
    if (paired) b(inLane(1).length === rows.filter((r) => r[2] !== null).length && scaled(1, 2) && Math.min(...inLane(1).flatMap((p) => [p[1], p[2]])) > Math.max(...inLane(0).flatMap((p) => [p[1], p[2]])) - 0.1 && all(svg, (n) => n.tag === "text").some((n) => n.textContent === "Net premium"), "THEIR PREMIUM IN A LANE OF ITS OWN, named, under their days");
    for (const [name, day] of [["sectors.best", "sectors.bestDay"], ["sectors.worst", "sectors.worstDay"], ["sectors.turn", "sectors.turnDay"]]) if (f[name] && f[day]) { const p = nums(strokes(groupsOf(svg, day)[0])[0].getAttribute("d")), v = f[day].v; b(Math.floor(p[0] / step) === found(name) && (Math.abs(p[1] - p[2]) < 0.2 || Math.sign(p[1] - p[2]) === Math.sign(v)), "a cited sector stands in its own place, on its own side of the line"); }
    if (f["sectors.turnNet"]) { const p = nums(strokes(groupsOf(svg, "sectors.turnNet")[0])[0].getAttribute("d")), v = f["sectors.turnNet"].v; b(p[1] === lanes[1] && Math.sign(p[1] - p[2]) === Math.sign(v) && Math.sign(v) !== Math.sign(F["sectors.turnDay"].v), "and its premium against its own line, on the other side from its stocks"); }
    if (f["sectors.wider"]) inYear(b, svg, "sectors.wider", art.gap, 10 * (rows[0][1] - rows[rows.length - 1][1]));
    void H;
  },
  flagged(b, svg, art, f, W) {
    const cells = svg.querySelectorAll(".mr-cell"), tick = nums(svg.querySelectorAll(".mr-tick")[0].getAttribute("d"))[0];
    b(cells.length === Math.min(5, art.flagged.bars.length) && near(tick / W, art.flagged.five, 0.006), "five names' segments end at their share");
    if (f["flagged.five"]) b(near(tick / W, f["flagged.five"].v, 0.006), "the cited share is where they end");
  },
  funds(b, svg, art, f, W, H, ids, F) {
    const band = svg.querySelectorAll(".mr-band")[0], one = 2 * at(band, "width"), zero = at(band, "x") - one / 4, X = (p) => zero + p * one, names = all(svg, (n) => n.tag === "text" && ["SPY", "QQQ", "IWM"].includes(n.textContent)), cited = (t) => ids.some((id) => id.startsWith("funds." + t.toLowerCase()));
    b(names.map((n) => n.textContent).join(" ") === art.funds.map((r) => r[0]).join(" ") && names.every((n, i) => near(at(n, "y") - 4, (H * (i + 0.5)) / art.funds.length, 0.2)), "every fund has its own row");
    const rest = svg.querySelectorAll(".mr-dim"), resting = art.funds.flatMap((r, i) => (!cited(r[0]) && r[1] !== null ? [[r[1] / 1000, (H * (i + 0.5)) / art.funds.length]] : []));
    b(rest.length === resting.length && resting.every(([q, y], i) => near(at(rest[i], "cx"), X(q), 0.3) && near(at(rest[i], "cy"), y, 0.2)), "a fund nobody cites rests at its own place");
    for (const [i, [t, p, sum]] of art.funds.entries()) {
      const key = "funds." + t.toLowerCase(), own = ids.filter((id) => id.startsWith(key));
      if (!own.length) continue;
      const g = groupsOf(svg, own[0])[0], c = dots(g)[0], place = F[key + "Place"] ? F[key + "Place"].v : p === null ? null : p / 1000, said = all(g, (n) => n.tag === "text").map((n) => n.textContent);
      b(place === null ? !c : near(at(c, "cx"), X(place), 0.3) && near(at(c, "cy"), (H * (i + 0.5)) / art.funds.length, 0.2), t + " STANDS AT ITS PLACE AMONG THE SUMS OF ITS YEAR");
      b(place === null || strokes(g).some((n) => { const q = nums(n.getAttribute("d")); return q.length === 3 && near(q[0], X(0.5)) && near(q[2], X(place), 0.3); }), t + "'s light runs from the middle of its year");
      if (f[key + "Sum"]) b(said.includes(f[key + "Sum"].display), key + "Sum is printed on its own row");
      if (f[key + "Place"]) b(said.some((x) => f[key + "Place"].display.startsWith(x) && /^\d/.test(x)), key + "Place is printed on its own row");
      const paid = all(g, (n) => n.tag === "text" && /\$/.test(n.textContent))[0], v = (F[key + "Sum"] || { v: 1e6 * sum }).v;
      if (paid) b(paid.className === (v < 0 ? "lx-tx-down" : v > 0 ? "lx-tx-up" : "lx-tx-1"), "money in and money out are told apart");
    }
    void W;
  },
  rates(b, svg, art, f, W, H, ids) {
    const band = svg.querySelectorAll(".mr-band")[0], day = at(band, "height") / 2, zero = at(band, "y") + day, rows = art.rates.filter((r) => r[2] > 0), step = W / rows.length, bars = all(svg, (n) => n.tag === "path" && Number(n.getAttribute("stroke-width")) >= 4 && /V/.test(n.getAttribute("d") || "")).map((n) => nums(n.getAttribute("d"))).filter((p) => near(p[1], zero)).sort((p, q) => p[0] - q[0]);
    b(bars.length === rows.length && rows.every((r, i) => near(bars[i][0], step * (i + 0.5)) && near((zero - bars[i][2]) / day, (ids.includes("rates." + r[0]) ? 1e4 * f["rates." + r[0]].v : r[1]) / r[2], 0.06)), "EVERY MARKET IN ITS OWN USUAL DAYS, one usual day shaded");
    for (const r of rows) if (f["rates." + r[0]]) b(all(groupsOf(svg, "rates." + r[0])[0], (n) => n.tag === "text").some((n) => n.textContent === f["rates." + r[0]].display), r[0] + "'s own move is printed at its bar");
  },
  groups(b, svg, art, f, W, H, ids, F) {
    if (!f["groups.leadDay"]) return;
    const c = dots(groupsOf(svg, "groups.leadDay")[0])[0], zero = nums(all(svg, (n) => n.tag === "path" && n.className === "mr-tick")[0].getAttribute("d"))[0];
    b(f["groups.leadDay"].v > 0 ? at(c, "cx") > zero : at(c, "cx") < zero, "the leading group stands on its own side of no change");
    b(svg.querySelectorAll(".mr-dim").length === art.groups.length - (art.groups.some((g) => F["groups.lead"].v.split(/,| and /)[0].trim() === g[0]) ? 1 : 0), "every other group is there");
    void W;
  },
  calendar(b, svg, art, f, W) {
    const days = art.calendar, step = W / days.length;
    if (f["calendar.release"]) { const x = nums(strokes(groupsOf(svg, "calendar.release")[0])[0].getAttribute("d"))[0]; b(Math.floor(x / step) === days.findIndex((d) => d.r && d.r[0] === f["calendar.release"].v), "the release stands on its day"); }
    if (f["calendar.report"]) { const c = dots(groupsOf(svg, "calendar.report")[0])[0]; b(Math.floor(at(c, "cx") / step) === days.findIndex((d) => d.e.some((r) => r[0] === f["calendar.report"].v)), "the report stands on its day"); }
  },
});

const AXIS = /^(?:0%|100%|1w|1m|3m|1y|(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d{1,2})$/;

function battery(more = []) {
  const { UI, host } = bootLux([], { files: [FILE], more: { [FILE]: more } }), A = UI.marketArt, out = [], drawn = new Map();
  let n = 0;
  for (const w of WORLD) {
    if (more.length && out.length > 3) break;
    const { art } = w.d, sets = new Map(), take = (kind, ids) => { if (ids.length) sets.set(kind + " " + ids.join(" "), [kind, ids]); };
    for (const x of w.items) {
      const ids = [...new Set(x.cites)].filter((id) => w.facts[id]), rest = x.pic && A.holds(x.pic, art) ? x.pic : ids.map((id) => A.kindOf(id, art)).find(Boolean);
      if (!rest) continue;
      const by = new Map();
      for (const id of ids) { const k = A.kindOf(id, art, rest); if (k) by.set(k, [...(by.get(k) || []), id]); }
      if (by.has(rest)) for (const [kind, own] of by) take(kind, own);
    }
    for (const [kind, own] of sets.values()) {
      drawn.set(kind, (drawn.get(kind) || 0) + 1);
      for (const [W, tall] of SIZES) {
        const H = Math.max(tall, A.least(kind, own)), where = w.name + ", " + kind + " [" + (own.length > 4 ? "all" : own.join(" ")) + "] at " + W + "x" + H + ": ", b = (c, m) => { n++; if (!c) out.push(where + m); };
        const el = host(W, H);
        let r = null;
        const facts = Object.fromEntries([...own, ...own.flatMap(companions)].filter((id) => w.facts[id]).map((id) => [id, w.facts[id]]));
        try { r = A.draw(el, W, H, { kind, art, facts, ids: own, slot: w.d.slot }); } catch (e) { out.push(where + "did not draw: " + e.message); continue; }
        const marked = new Set(r.marks.flatMap((m) => m.ids));
        b(own.every((id) => marked.has(id) && groupsOf(r.svg, id).length > 0), "a cited figure has no mark: " + own.filter((id) => !marked.has(id)).join(" "));
        b(r.marks.every((m) => m.x >= -1 && m.x <= W + 1 && m.y >= -1 && m.y <= H + 1), "a mark stands outside the picture");
        let clean = true;
        walk(r.svg, (k) => { for (const v of k.attrs.values()) if (/NaN|undefined|Infinity|null/.test(v)) clean = false; });
        b(clean, "an attribute is not a number");
        const texts = all(r.svg, (k) => k.tag === "text").map((k) => { const t = k.textContent, wide = 7 * t.length, x = at(k, "x"), a = k.getAttribute("text-anchor"), x0 = a === "end" ? x - wide : a === "middle" ? x - wide / 2 : x; return { t, x0, x1: x0 + wide, y0: at(k, "y") - 9, y1: at(k, "y") + 2, axis: k.className === "lx-tx-3" }; });
        b(texts.every((t) => t.x0 >= -1 && t.x1 <= W + 1.5 && t.y0 >= -1.2 && t.y1 <= H + 1.2), "a label leaves the picture: " + JSON.stringify(texts.find((t) => t.x0 < -1 || t.x1 > W + 1.5 || t.y0 < -1.2 || t.y1 > H + 1.2)));
        const hit = texts.flatMap((p, i) => texts.slice(i + 1).filter((q) => p.x0 < q.x1 - 1 && p.x1 > q.x0 + 1 && p.y0 < q.y1 - 0.5 && p.y1 > q.y0 + 0.5).map((q) => p.t + " / " + q.t));
        b(!hit.length, "two labels overlap: " + hit[0]);
        const drawn = all(r.svg, (k) => k.tag === "path" && k.getAttribute("fill") === "none" && /C/.test(k.getAttribute("d") || ""))[0], way = drawn ? anchors(drawn.getAttribute("d")) : [];
        const crossed = texts.find((t) => !t.axis && way.some((p, i) => i && [0, 0.25, 0.5, 0.75, 1].some((k) => { const x = way[i - 1][0] + k * (p[0] - way[i - 1][0]), y = way[i - 1][1] + k * (p[1] - way[i - 1][1]); return x > t.x0 + 1 && x < t.x1 - 1 && y > t.y0 + 1.5 && y < t.y1 - 1.5; })));
        b(!crossed, "a label lies across its own curve: " + (crossed && crossed.t));
        const spans = all(r.svg, (k) => k.tag === "path" && k.className === "mr-span" && /V/.test(k.getAttribute("d"))).map((k) => nums(k.getAttribute("d")));
        const struck = texts.find((t) => spans.some(([x, y0, y1]) => x > t.x0 - 1 && x < t.x1 + 1 && Math.max(y0, y1) > t.y0 + 1 && Math.min(y0, y1) < t.y1 - 1));
        b(!struck, "a label lies across the gap it names: " + (struck && struck.t));
        const bars = all(r.svg, (k) => k.tag === "g" && k.getAttribute("data-f")).flatMap((g) => all(g, (k) => k.tag === "path" && k.className === "mr-dimbar")).map((k) => { const p = nums(k.getAttribute("d")), w = at(k, "stroke-width") / 2; return [p[0] - w, Math.min(p[1], p[2]), p[0] + w, Math.max(p[1], p[2])]; });
        const barred = texts.find((t) => bars.some((q) => q[0] < t.x1 - 1 && q[2] > t.x0 + 1 && q[1] < t.y1 - 1.5 && q[3] > t.y0 + 1.5));
        b(!barred, "a label lies across a lit bar: " + (barred && barred.t));
        const floors = ["breadth", "iv"].includes(kind) ? all(r.svg, (k) => k.tag === "path" && /^M0 [\d.]+H[\d.]+$/.test(k.getAttribute("d") || "")).map((k) => nums(k.getAttribute("d"))[1]) : [], underlined = texts.find((t) => floors.some((y) => y > t.y0 + 1.5 && y < t.y1 - 1.5));
        b(!underlined, "a label is struck through by the line it stands on: " + (underlined && underlined.t));
        const said = Object.values(w.facts).flatMap((x) => (typeof x.display === "string" ? [x.display, x.display.replace(" TRT", ""), x.display.replace(" percentile", ""), x.display.replace(" points", ""), ...(x.display.match(/\d\d:\d\d/g) || [])] : [])).sort((p, q) => q.length - p.length);
        for (const t of texts) { if (AXIS.test(t.t)) continue; let rest = t.t.split("Nasdaq 100").join("").replace(/\b(?:[A-Z]{3}\d{3}|10Y|30Y)\b/g, ""); for (const d of said) if (d && rest.includes(d)) rest = rest.split(d).join(""); b(!/\d/.test(rest), "a figure that is no fact's: " + t.t); }
        try { HEAR[kind](b, r.svg, art, Object.fromEntries(own.map((id) => [id, w.facts[id]])), W, H, own, facts); } catch (e) { out.push(where + "could not be read back: " + e.message); }
      }
    }
  }
  return { out, n, A, drawn };
}

const right = battery();
checks += right.n;
fails.push(...right.out.slice(0, 40));
for (const w of WORLD) for (const id of new Set(w.items.flatMap((x) => x.cites))) {
  const page = right.A.kindOf(id, w.d.art), leaf = pictureOf(id);
  ok(page === null || page === leaf, "the page and the leaf choose the same picture for " + id + ": " + page + " and " + leaf);
  for (const near of ["path", "breadth", "sectors", "iv"]) if (right.A.holds(near, w.d.art) && page) ok((right.A.kindOf(id, w.d.art, near) === near) === covers(near, id), "the page and the leaf agree on whether " + near + " covers " + id);
}
ok(right.A.kinds.every((k) => right.drawn.has(k)), "a sentence of the site's draws every picture the page has: missing " + right.A.kinds.filter((k) => !right.drawn.has(k)).join(" "));
ok(right.A.kinds.every((k) => { const t = right.A.said(k); return t && t.split(" ").length <= 9 && !/[.\u2014]/.test(t); }), "every picture has a short name");
for (const w of WORLD) {
  const r = marketFallback(w.d, heldThemes(w.d));
  for (const x of [...r.points, r.tension, ...r.watch].filter(Boolean)) for (const id of x.cites) { const k = right.A.kindOf(id, r.art, x.pic); if (right.A.kindOf(id, w.d.art, x.pic)) ok(k !== null, w.name + ": the reading carries the picture for " + id); }
}

const PLANTS = [
  ["the index's bar taken from the history and not from the fact", "now = day === null ? last(bp) : 1e4 * day, usual", "now = day === null ? last(bp) : 1e4 * day * 1.3, usual"],
  ["an index with no name", "text: art.index.label + (c.said(\"index.day\") ? \" \" + c.said(\"index.day\") : \"\")", "text: c.said(\"index.day\") || \" \""],
  ["premium in thousands", "now = net === null ? last(m) : net / 1e6, share", "now = net === null ? last(m) : net / 1.1e6, share"],
  ["the usual day at twice its size", "Math.abs(1e4 * Math.log(1 + now / 1e4)) / times : null", "2 * Math.abs(1e4 * Math.log(1 + now / 1e4)) / times : null"],
  ["a year of up days alone", "for (const way of [1, -1]) s(\"path\", { class: \"mr-rest\"", "for (const way of [1, 1]) s(\"path\", { class: \"mr-rest\""],
  ["SPY and IWM named for one another", "fund(\"index.spyDay\", \"SPY\"), fund(\"index.smallDay\", \"IWM\")", "fund(\"index.spyDay\", \"IWM\"), fund(\"index.smallDay\", \"SPY\")"],
  ["a fund's day at a third of its height", "v: 1e4 * c.v(id), text: name", "v: 3e3 * c.v(id), text: name"],
  ["the share that rose drawn from the left", "const x0 = right ? X(1 - share) : 0, x1 = right ? W : X(share)", "const x0 = right ? 0 : 0, x1 = right ? X(share) : X(share)"],
  ["the average at the index's height", "const x = t.X(t.at(1e4 * v)), y = t.Y(1e4 * v), g", "const x = t.X(t.at(1e4 * v)), y = t.Y(1e4 * own[0][1]) + 2 * i, g"],
  ["today off the scale of its year", "beam(g, \"M\" + f1(X(v)) + \" \" + f1(y - 5) + \"v10\"", "beam(g, \"M\" + f1(end * c.v(id)) + \" \" + f1(y - 5) + \"v10\""],
  ["the gap placed among the breadths", "yearOf(c, \"sectors.wider\", art.gap, 10 *", "yearOf(c, \"sectors.wider\", art.gap, 7 *"],
  ["the low off its own height", "[[\"tide.low\", \"tide.lowAt\"], low, \"tide.lowAt\"", "[[\"tide.low\", \"tide.lowAt\"], low === null ? null : 0.8 * low, \"tide.lowAt\""],
  ["a path that skips the clock", "const X = (m) => (m / most) * (W - gut)", "const X = (m) => Math.sqrt(m / most) * (W - gut)"],
  ["the realised line on another scale", "const y = Y(1000 * past), g = c.mark([\"vol.past\"]", "const y = Y(900 * past), g = c.mark([\"vol.past\"]"],
  ["the flip at the price", "s(\"path\", { class: \"mr-flip\", d: \"M\" + f1(X(flip))", "s(\"path\", { class: \"mr-flip\", d: \"M\" + f1(X(px))"],
  ["the previous book at today's price", "const x = X(row.was), v = c.v(\"dealers.spyBefore\")", "const x = X(px), v = c.v(\"dealers.spyBefore\")"],
  ["a sector's bar upside down", "Y: (v) => zero - v * unit };", "Y: (v) => zero - Math.abs(v) * unit };"],
  ["the stocks' days again where their premium belongs", "cell(X(i), net.Y(r[2]), net.zero, toneOf(r[2]), svg)", "cell(X(i), net.Y(r[1]), net.zero, toneOf(r[2]), svg)"],
  ["premium beside its stocks and never against them", "q = v === null ? rows[t][2] : v / 1e6, y = net.Y(q)", "q = v === null ? -rows[t][2] : -v / 1e6, y = net.Y(q)"],
  ["premium with no name", "c.note(\"Net premium\", W, mid + 11, \"end\") || c.note(\"Net premium\", 0, mid + 11);", ""],
  ["the release on the next day", "const at = days.findIndex((d) => d.r && d.r[0] === due)", "const at = days.findIndex((d) => d.r && d.r[0] === due) + 1"],
  ["a strip that does not sum", "const w = (q.share / most) * W, g = c.mark(q.ids", "const w = (q.share / most) * W * 0.9, g = c.mark(q.ids"],
  ["chance on a scale of its own", "[{ t: \"\", share: chance, ids: [] }]", "[{ t: \"\", share: Math.min(1, 1.3 * chance), ids: [] }]"],
  ["a cited figure with no mark", "if (own.length) marks.push({ ids: own, x, y });", "if (own.length > 1) marks.push({ ids: own, x, y });"],
  ["labels that ignore one another", "&& !held.some((q) => b[0] < q[2] + 4 && b[2] > q[0] - 4 && b[1] < q[3] + 1 && b[3] > q[1] - 1);", ";"],
  ["labels laid across the curve", " || !clear([x0, ty - 9, x1, ty + 2])", ""],
  ["a name laid across the lit bar", "c.note(\"Net premium\", W, mid + 11, \"end\") ||", "c.note(\"Net premium\", W, mid + 24, \"end\") ||"],
  ["labels struck through by the gap they name", "c.keep(x, y0, x, y1);", ""],
  ["labels struck through by the line they stand on", "c.keep(0, zero, W, zero);", ""],
  ["a label past the edge", "const halfFor = (c, text) => Math.min(c.W * 0.5, c.W - wide(text) - 10);", "const halfFor = (c) => c.W * 0.5;"],
  ["a figure of its own", "said: (c.said(id) || F.pct(chance, 0)) + \" by chance\"", "said: \"33% by chance\""],
  ["a fund at its neighbour's place", "p: place ?? (at === null ? null : at / 1000)", "p: (art.funds[0][1] ?? 500) / 1000"],
  ["a middle of the year that is not its middle", "x: f1(X(0.25)), y: 0, width: f1(X(0.75) - X(0.25))", "x: f1(X(0.1)), y: 0, width: f1(X(0.9) - X(0.1))"],
  ["redemptions in the ink of new shares", "tone: toneOf(usd ?? sum ?? 0)", "tone: toneOf(Math.abs(usd ?? sum ?? 0))"],
  ["the median off the middle", "const x = t.X(0.5), at = mid ?? usual;", "const x = t.X(0.4), at = mid ?? usual;"],
  ["the usual change at the median's height", "f1(t.Y(10 * usual)) + \"h26\"", "f1(t.Y(10 * at)) + \"h26\""],
  ["the leading group on the wrong side", "const x = X(1e4 * day), tone = toneOf(day)", "const x = X(-1e4 * day), tone = toneOf(day)"],
  ["markets in percent and not in usual days", "z: (v === null ? bp : 1e4 * v) / usual };", "z: (v === null ? bp : 1e4 * v) / 60 };"],
];
for (const [name, from, to] of PLANTS) {
  let bad = null;
  try { bad = battery([[from, to]]); } catch (e) { ok(false, "plant did not apply: " + name + ": " + e.message); continue; }
  ok(bad.out.length > 0, "a planted wrong build passed: " + name);
}

{
  const strip = (more = []) => {
    const { UI, host } = bootLux([], { files: [FILE], more: { [FILE]: more } }), bad = [], need = (c, m) => { if (!c) bad.push(m); };
    for (const [W, days, from] of [[272, 250, 0], [272, 250, 192], [300, 239, 10], [460, 250, 0]]) {
      const pick = mulberry32(W + from), over = Array.from({ length: 252 }, (_, i) => (i >= from && i < from + days && i < 250 && pick() > 0.02 ? 1 : 0)), on = over.map((v) => (v && pick() < 0.06 ? 1 : 0)), hex = (xs) => xs.reduce((s, _, i) => (i % 4 ? s : s + ((xs[i] << 3) | (xs[i + 1] << 2) | (xs[i + 2] << 1) | xs[i + 3]).toString(16)), "");
      const r = UI.marketArt.often(host(W, 14), W, 14, { on: hex(on), over: hex(over) }), first = over.indexOf(1), end = over.lastIndexOf(1) + 1, step = (W - 5) / (end - first), x = (i) => step * (i - first + 0.5), xs = (n) => (n.getAttribute("d").match(/M[^M]+/g) || []).map((q) => nums(q)[0]), rest = xs(all(r.svg, (n) => n.className === "mr-year")[0]), lit = strokes(r.svg).slice(1), days2 = on.flatMap((v, i) => (v ? [i] : []));
      need(r.held === days2.length && r.n === over.filter(Boolean).length && rest.length === over.filter((v, i) => v && !on[i]).length, "every session counted is on the strip");
      need(xs(lit[0]).length === days2.length && xs(lit[0]).every((v, i) => near(v, x(days2[i]), 0.2)) && near(x(first), step / 2, 0.01), "THE SESSIONS IT HELD STAND WHERE THEY FELL, the strip as wide as the past it counts");
      need(xs(lit[lit.length - 1])[0] > x(end - 1), "and today stands after them");
    }
    need(UI.marketArt.often(host(272, 14), 272, 14, { on: "", over: "" }) === null, "nothing counted, nothing drawn");
    return bad;
  };
  const bad = strip();
  ok(!bad.length, "HOW OFTEN IT HELD: " + bad.join("; "));
  checks += 12;
  for (const [name, from, to] of [["a strip that starts a year back whatever it knows", "X = (i) => step * (i - first + 0.5)", "X = (i) => step * (i + 0.5)"], ["sessions out of their order", "return [v >> 3 & 1, v >> 2 & 1, v >> 1 & 1, v & 1]; });", "return [v & 1, v >> 1 & 1, v >> 2 & 1, v >> 3 & 1]; });"], ["a session it never counted", "(v && known[i] ? [i] : [])", "(v || i % 40 === 7 ? [i] : [])"]]) {
    let got = [];
    try { got = strip([[from, to]]); } catch (e) { got = [/did not apply|matched/.test(e.message) ? "" : e.message].filter(Boolean); }
    ok(got.length > 0, "a planted wrong strip passed: " + name);
  }
}

if (fails.length) { console.log("\u2717 flows-market-art: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 40).join("\n  ")); process.exit(1); }
console.log("\u2713 flows-market-art: " + checks + " checks, " + (PLANTS.length + 3) + " planted wrong builds each failed: " + right.A.kinds.length + " pictures over " + WORLD.length + " synthetic markets at four sizes, every cited figure marked at its own value on the picture's own scale, no label over another or outside, no figure that is not a fact's, and the sessions a pattern held where they fell");
