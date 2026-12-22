import { buildMarketDossier, marketIndex } from "../shared/flows-market-dossier.js";
import { companions, covers, marketFallback, pictureOf } from "../shared/flows-market-reading.js";
import { heldThemes } from "../shared/flows-market-themes.js";
import { bootLux } from "./lib/lux-boot.mjs";
import { WORLDS, marketWorld } from "./lib/market-worlds.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };

const FILE = "flows-market-art.js", SIZES = [[272, 44], [308, 60], [350, 64], [432, 120]];
const LIVE = { "tide.agree": 0.62 };
const MORE = [{ seed: 7, index: -1.4, up: 0.31, tide: 0.12, iv: 1.8, ivUp: 0.77, funds: { SPY: { sum: -2.41e10, z: -3.4, last: -2.2e9 }, QQQ: { sum: 3.1e9, n: 80 }, IWM: { sum: 0, z: 0.4, last: null } } }, { seed: 9, index: 0.7, small: -0.9, up: 0.58, tide: 0.86, iv: -0.9, ivUp: 0.31, realised: 0.09 },
  { seed: 31, index: 1.4, up: 0.66, tide: 0.7, sectors: { Technology: { move: 0.024, net: -1.4e8 }, Energy: { move: -0.012, net: 3e7 } } }];
const WORLD = [...Object.values(WORLDS).map((w) => w.spec), ...MORE].map((spec) => { const w = marketWorld(spec), d = buildMarketDossier(w.input, { session: w.session }); return { name: "seed " + (spec.seed ?? 0) + " index " + (spec.index ?? 0), d, facts: Object.fromEntries(marketIndex(d)) }; });
for (const w of WORLD) for (const [id, v] of Object.entries(LIVE)) if (!w.facts[id] && w.facts["tide.net"]) w.facts[id] = { ...w.facts["tide.net"], v, display: "62%", label: "Days net premium and the index had the same sign", note: null };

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

const HEAR = Object.freeze({
  index(b, svg, art, f, W, H, ids, F) {
    const bars = svg.querySelectorAll(".mr-rest")[0].getAttribute("d").match(/M[^M]+/g).map(nums), y = fitLine(bars.map((p, i) => [art.index.bp[i], p[2]]));
    for (const [id, key] of [["index.day", "index.day"], ["index.spyDay", "index.spyDay"], ["index.smallDay", "index.smallDay"]]) {
      if (!f[id]) continue;
      const g = groupsOf(svg, id)[0], ys = strokes(g).flatMap((n) => nums(n.getAttribute("d")));
      b(ys.some((v) => near(v, y(1e4 * f[key].v), 0.6)), id + " stands at its own height among the year's days");
      const word = id === "index.spyDay" ? "SPY " : id === "index.smallDay" ? "IWM " : "";
      b(all(g, (n) => n.tag === "text").some((n) => n.textContent === word + f[key].display), id + " is named and printed as the sentence prints it");
    }
    if (f["index.times"]) { const usual = Math.abs(1e4 * Math.log(1 + F["index.day"].v)) / f["index.times"].v, ys = nums(strokes(groupsOf(svg, "index.times")[0])[0].getAttribute("d")); b(near(ys[1], y(usual), 0.6) && near(ys[4], y(-usual), 0.6), "the usual day's two lines stand at the usual day"); }
  },
  tide(b, svg, art, f, W, H, ids, F) {
    const bars = svg.querySelectorAll(".mr-rest")[0].getAttribute("d").match(/M[^M]+/g).map(nums), y = fitLine(bars.map((p, i) => [art.tide.year[i], p[2]])), g = groupsOf(svg, "tide.net")[0];
    if (g) b(strokes(g).some((n) => near(ends(n.getAttribute("d")).last, y(f["tide.net"].v / 1e6), 0.6)), "the session's bar ends at its net premium");
    if (f["tide.year"]) b(near(nums(strokes(groupsOf(svg, "tide.year")[0])[0].getAttribute("d"))[1], y(F["tide.net"].v / 1e6), 0.6), "the percentile's line stands at the session's level");
    if (f["tide.agree"]) { const lit = strokes(groupsOf(svg, "tide.agree")[0]), track = nums(lit[0].getAttribute("d")), beam = nums(lit[1].getAttribute("d")); b(near((beam[2] - beam[0]) / (track[2] - track[0]), f["tide.agree"].v, 0.01), "the agreeing days' strip is their share"); }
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
    for (const id of ["breadth.equal", "breadth.cap", "index.day"]) if (f[id]) b(near(at(dots(groupsOf(svg, id)[0])[0], "cy"), y(1e4 * f[id].v), 0.6), id + " stands at its own height");
  },
  five(b, svg, art, f, W) {
    const cells = svg.querySelectorAll(".mr-cell"), ticks = svg.querySelectorAll(".mr-tick").map((n) => nums(n.getAttribute("d"))[0]), rows = art.five.rows, most = Math.max(1, art.five.five);
    b(cells.length === 10 && rows.every((r, i) => near(at(cells[i], "width") + 1.5, (r[1] / most) * W, 0.4) || r[1] * W < 3), "each segment is its name's share");
    b(near(ticks[0] / W, art.five.five / most, 0.006) && near(ticks[1] / W, art.five.cap, 0.006), "the two ends stand at five names' shares");
    if (f["breadth.leadShare"]) b(near(at(all(groupsOf(svg, "breadth.leadShare")[0], (n) => n.tag === "rect")[0], "width") + 1.5, (f["breadth.leadShare"].v / most) * W, 0.4), "the leader's segment is its share");
  },
  iv(b, svg, art, f, W) {
    const line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), y = fitLine(line.map((p, i) => [art.iv.pts[i], p[1]]));
    if (f["vol.median"]) { const c = dots(groupsOf(svg, "vol.median")[0])[0]; b(near(at(c, "cy"), y(10 * f["vol.median"].v), 0.6) && near(at(c, "cx"), W / 2), "the median stands in the middle at its own height"); }
    if (f["vol.up"]) { const p = nums(strokes(groupsOf(svg, "vol.up")[0])[0].getAttribute("d")); b(near((p[2] - p[0]) / W, f["vol.up"].v, 0.004), "the share whose volatility rose"); }
  },
  term(b, svg, art, f, W) {
    const row = art.term[0], line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), y = fitLine(line.map((p, i) => [row.iv[i], p[1]])), x = fitLine(line.map((p, i) => [Math.log(row.x[i]), p[0]]));
    if (f["vol.spy"]) { const c = dots(groupsOf(svg, "vol.spy")[0])[0]; b(near(at(c, "cy"), y(1000 * f["vol.spy"].v), 0.8) && near(at(c, "cx"), x(Math.log(30)), 0.8), "SPY's month stands on its curve"); }
    if (f["vol.past"]) b(near(nums(svg.querySelectorAll(".mr-dash")[0].getAttribute("d"))[1], y(1000 * f["vol.past"].v), 0.8), "what the month realised is a line on the same scale");
    void W;
  },
  corr(b, svg, art, f, W) {
    if (f["vol.corr"]) b(near(nums(strokes(groupsOf(svg, "vol.corr")[0])[0].getAttribute("d"))[0] / W, f["vol.corr"].v, 0.004), "the priced correlation on a scale from nothing to one");
    if (f["vol.corrPast"]) b(near(nums(strokes(groupsOf(svg, "vol.corrPast")[0])[0].getAttribute("d"))[0] / W, f["vol.corrPast"].v, 0.004), "the realised one on the same scale");
  },
  gamma(b, svg, art, f, W) {
    const row = art.gamma.find((r) => r.t === "SPY"), x = (v) => ((v - row.x[0]) / (row.x[row.x.length - 1] - row.x[0])) * W, line = anchors(all(svg, (n) => n.tag === "path" && n.getAttribute("fill") === "none" && /C/.test(n.getAttribute("d") || ""))[0].getAttribute("d")), y = fitLine(line.map((p, i) => [row.g[i], p[1]]));
    if (f["dealers.spyFlip"]) b(near(nums(svg.querySelectorAll(".mr-flip")[0].getAttribute("d"))[0], x(f["dealers.spyFlip"].v), 0.6) && near(nums(svg.querySelectorAll(".mr-flip")[0].getAttribute("d"))[1] + 6, y(0), 0.6), "the flip stands at its price, on the line where gamma is nothing");
    if (f["dealers.spyGamma"]) { const c = dots(groupsOf(svg, "dealers.spyGamma")[0])[0]; b(near(at(c, "cx"), x(row.px), 0.6), "the book is read at the price"); b(f["dealers.spyGamma"].v > 0 ? at(c, "cy") < y(0) : at(c, "cy") > y(0), "long gamma above the line, short below"); }
  },
  gammaq(b, svg, art, f, W) {
    const row = art.gamma.find((r) => r.t === "QQQ"), x = (v) => ((v - row.x[0]) / (row.x[row.x.length - 1] - row.x[0])) * W;
    if (f["dealers.qqqGamma"]) b(near(at(dots(groupsOf(svg, "dealers.qqqGamma")[0])[0], "cx"), x(row.px), 0.6), "QQQ's book is read at QQQ's price");
  },
  sectors(b, svg, art, f, W, H, ids, F) {
    const rows = art.sectors, step = W / rows.length, top = Math.max(...rows.map((r) => Math.abs(r[1]))), found = (id) => rows.findIndex((r) => r[0] === f[id].v);
    const bar = (id, i, v) => { const p = nums(strokes(groupsOf(svg, id)[0])[0].getAttribute("d")); return { x: p[0], zero: p[1], y: p[2], i, v }; };
    const seen = [];
    for (const [name, day] of [["sectors.best", "sectors.bestDay"], ["sectors.worst", "sectors.worstDay"], ["sectors.turn", "sectors.turnDay"]]) if (f[name] && f[day]) seen.push(bar(day, found(name), 1e4 * f[day].v));
    for (const q of seen) b(q.i >= 0 && Math.abs(q.x - step * (q.i + 0.5)) < step / 2 && (q.v === 0 || Math.sign(q.zero - q.y) === Math.sign(q.v)), "a cited sector stands in its own place, on its own side of the line");
    for (let i = 1; i < seen.length; i++) if (Math.abs(seen[i].v) > top * 0.05 && Math.abs(seen[0].v) > top * 0.05) b(near((seen[i].zero - seen[i].y) / seen[i].v, (seen[0].zero - seen[0].y) / seen[0].v, 0.02 + 0.2 / Math.abs(seen[i].v)), "every sector is on one scale");
    if (f["sectors.turnNet"] && ids.includes("sectors.turnNet")) { const p = nums(strokes(groupsOf(svg, "sectors.turnNet")[0])[0].getAttribute("d")), v = f["sectors.turnNet"].v; b(Math.sign(p[1] - p[2]) === Math.sign(v) && Math.sign(p[1] - p[2]) !== Math.sign(F["sectors.turnDay"].v), "its premium stands on the other side of the line from its stocks"); }
    void H;
  },
  flagged(b, svg, art, f, W) {
    const cells = svg.querySelectorAll(".mr-cell"), tick = nums(svg.querySelectorAll(".mr-tick")[0].getAttribute("d"))[0];
    b(cells.length === Math.min(5, art.flagged.bars.length) && near(tick / W, art.flagged.five, 0.006), "five names' segments end at their share");
    if (f["flagged.five"]) b(near(tick / W, f["flagged.five"].v, 0.006), "the cited share is where they end");
  },
  funds(b, svg, art, f, W, H, ids, F) {
    const band = svg.querySelectorAll(".mr-band")[0], one = at(band, "width") / 2, mid = at(band, "x") + one, names = all(svg, (n) => n.tag === "text" && ["SPY", "QQQ", "IWM"].includes(n.textContent)), cited = (t) => ids.some((id) => id.startsWith("funds." + t.toLowerCase()));
    b(names.map((n) => n.textContent).join(" ") === art.funds.map((r) => r[0]).join(" ") && names.every((n, i) => near(at(n, "y") - 4, (H * (i + 0.5)) / art.funds.length, 0.2)), "every fund has its own row");
    b(svg.querySelectorAll(".mr-dim").length === art.funds.filter((r) => !cited(r[0]) && r[1] !== null).length, "a fund nobody cites rests");
    for (const [i, [t, z, sum]] of art.funds.entries()) {
      const key = "funds." + t.toLowerCase(), own = ids.filter((id) => id.startsWith(key));
      if (!own.length) continue;
      const g = groupsOf(svg, own[0])[0], c = dots(g)[0], far = F[key + "Place"] ? F[key + "Place"].v : z / 100, said = all(g, (n) => n.tag === "text").map((n) => n.textContent);
      b(z === null ? !c : near(at(c, "cx"), mid + far * one, 0.3) && near(at(c, "cy"), (H * (i + 0.5)) / art.funds.length, 0.2), t + " stands at its own place in its year");
      b(z === null || strokes(g).some((n) => { const p = nums(n.getAttribute("d")); return p.length === 3 && near(p[0], mid) && near(p[2], mid + far * one, 0.3); }), t + "'s light runs from the middle of its year");
      for (const k of ["Sum", "Place"]) if (f[key + k]) b(said.includes(f[key + k].display), key + k + " is printed on its own row");
      if (f[key + "Day"] && !f[key + "Sum"] && !f[key + "Place"]) b(said.includes(f[key + "Day"].display), "the day alone is printed when the day alone is cited");
      const paid = all(g, (n) => n.tag === "text" && /\$/.test(n.textContent))[0], v = (F[key + "Sum"] || { v: 1e6 * sum }).v;
      if (paid) b(paid.className === (v < 0 ? "lx-tx-down" : v > 0 ? "lx-tx-up" : "lx-tx-1"), "money in and money out are told apart");
    }
    void W;
  },
  groups(b, svg, art, f, W, H, ids, F) {
    if (!f["groups.leadDay"]) return;
    const c = dots(groupsOf(svg, "groups.leadDay")[0])[0], zero = nums(all(svg, (n) => n.tag === "path" && n.className === "mr-tick")[0].getAttribute("d"))[0];
    b(f["groups.leadDay"].v > 0 ? at(c, "cx") > zero : at(c, "cx") < zero, "the leading group stands on its own side of no change");
    b(svg.querySelectorAll(".mr-dim").length === art.groups.length - (art.groups.some((g) => F["groups.lead"].v.split(/,| and /)[0].trim() === g[0]) ? 1 : 0), "every other group is there");
    const far = f["groups.farDay"] && groupsOf(svg, "groups.farDay")[0] ? dots(groupsOf(svg, "groups.farDay")[0])[0] : null;
    if (far) b(near((at(c, "cx") - zero) / f["groups.leadDay"].v, (at(far, "cx") - zero) / f["groups.farDay"].v, Math.abs((at(c, "cx") - zero) / f["groups.leadDay"].v) * 0.02 + 1), "both on one scale");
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
  const { UI, host } = bootLux([], { files: [FILE], more: { [FILE]: more } }), A = UI.marketArt, out = [];
  let n = 0;
  for (const w of WORLD) {
    if (more.length && out.length > 3) break;
    const { art } = w.d, by = new Map();
    for (const id of Object.keys(w.facts)) { const k = A.kindOf(id, art); if (k) by.set(k, [...(by.get(k) || []), id]); }
    for (const [kind, ids] of by) {
      const mine = [...ids, ...Object.keys(w.facts).filter((id) => !ids.includes(id) && A.kindOf(id, art, kind) === kind)];
      const sets = [mine, ...mine.map((id) => [id])];
      if (kind === "breadth") sets.push(["breadth.up", "index.day"], ["breadth.down", "breadth.equal", "breadth.cap"]);
      if (kind === "sectors") sets.push(["sectors.best", "sectors.bestDay", "sectors.worst", "sectors.worstDay", "index.day"], ["sectors.turn", "sectors.turnDay", "sectors.turnNet", "sectors.turnShare"]);
      if (kind === "path") sets.push(["tide.net", "tide.year", "tide.high", "tide.highAt"], ["tide.net", "tide.low", "tide.lowAt"]);
      for (const wanted of sets) {
        const own = wanted.filter((id) => w.facts[id]);
        if (!own.length) continue;
        for (const [W, H] of SIZES) {
          const where = w.name + ", " + kind + " [" + (own.length > 4 ? "all" : own.join(" ")) + "] at " + W + "x" + H + ": ", b = (c, m) => { n++; if (!c) out.push(where + m); };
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
          const said = Object.values(w.facts).flatMap((x) => (typeof x.display === "string" ? [x.display, x.display.replace(" TRT", ""), ...(x.display.match(/\d\d:\d\d/g) || [])] : [])).sort((p, q) => q.length - p.length);
          for (const t of texts) { if (AXIS.test(t.t)) continue; let rest = t.t.split("Nasdaq 100").join("").replace(/\b[A-Z]{3}\d{3}\b/g, ""); for (const d of said) if (d && rest.includes(d)) rest = rest.split(d).join(""); b(!/\d/.test(rest), "a figure that is no fact's: " + t.t); }
          try { HEAR[kind](b, r.svg, art, Object.fromEntries(own.map((id) => [id, w.facts[id]])), W, H, own, facts); } catch (e) { out.push(where + "could not be read back: " + e.message); }
        }
      }
    }
  }
  return { out, n, A };
}

const right = battery();
checks += right.n;
fails.push(...right.out.slice(0, 40));
const kinds = new Set();
for (const w of WORLD) for (const id of Object.keys(w.facts)) {
  const page = right.A.kindOf(id, w.d.art), leaf = pictureOf(id);
  if (page) kinds.add(page);
  ok(page === null ? leaf === null || !["corr"].includes(leaf) : page === leaf, "the page and the leaf choose the same picture for " + id + ": " + page + " and " + leaf);
  for (const near of ["path", "breadth", "sectors"]) if (right.A.holds(near, w.d.art) && page) ok((right.A.kindOf(id, w.d.art, near) === near) === covers(near, id), "the page and the leaf agree on whether " + near + " covers " + id);
}
ok(right.A.kinds.every((k) => kinds.has(k)), "a world draws every picture the page has: missing " + right.A.kinds.filter((k) => !kinds.has(k)).join(" "));
ok(right.A.kinds.every((k) => { const t = right.A.said(k); return t && t.split(" ").length <= 9 && !/[.\u2014]/.test(t); }), "every picture has a short name");
for (const w of WORLD) {
  const r = marketFallback(w.d, heldThemes(w.d));
  for (const x of [...r.points, r.tension, ...r.watch].filter(Boolean)) for (const id of x.cites) { const k = right.A.kindOf(id, r.art, x.pic); if (right.A.kindOf(id, w.d.art, x.pic)) ok(k !== null, w.name + ": the reading carries the picture for " + id); }
}

const PLANTS = [
  ["the index's bar taken from the history and not from the fact", "const bp = art.index.bp, day = c.v(\"index.day\"), times = c.v(\"index.times\"), now = day === null ? last(bp) : 1e4 * day", "const bp = art.index.bp, day = c.v(\"index.day\"), times = c.v(\"index.times\"), now = day === null ? last(bp) : 1e4 * day * 1.3"],
  ["premium in thousands", "now = net === null ? last(m) : net / 1e6, share", "now = net === null ? last(m) : net / 1.1e6, share"],
  ["the usual day at twice its size", "Math.abs(1e4 * Math.log(1 + now / 1e4)) / times : null", "2 * Math.abs(1e4 * Math.log(1 + now / 1e4)) / times : null"],
  ["SPY and IWM named for one another", "fund(\"spy\", \"SPY\"), fund(\"small\", \"IWM\")", "fund(\"spy\", \"IWM\"), fund(\"small\", \"SPY\")"],
  ["a fund's day at a third of its height", "v: day === null ? null : 1e4 * day, text: name", "v: day === null ? null : 3e3 * day, text: name"],
  ["the share that rose drawn from the left", "const x0 = right ? X(1 - share) : 0, x1 = right ? W : X(share)", "const x0 = right ? 0 : 0, x1 = right ? X(share) : X(share)"],
  ["the average at the index's height", "const x = t.X(t.at(1e4 * v)), y = t.Y(1e4 * v), g", "const x = t.X(t.at(1e4 * v)), y = t.Y(1e4 * own[0][1]) + 2 * i, g"],
  ["the low drawn at the high", "[[\"tide.low\", \"tide.lowAt\"], low, \"tide.lowAt\"", "[[\"tide.low\", \"tide.lowAt\"], high ?? low, \"tide.lowAt\""],
  ["a path that skips the clock", "const X = (m) => (m / most) * (W - gut)", "const X = (m) => Math.sqrt(m / most) * (W - gut)"],
  ["the realised line on another scale", "const y = Y(1000 * past), g = c.mark([\"vol.past\"", "const y = Y(900 * past), g = c.mark([\"vol.past\""],
  ["the flip at the price", "s(\"path\", { class: \"mr-flip\", d: \"M\" + f1(X(flip))", "s(\"path\", { class: \"mr-flip\", d: \"M\" + f1(X(px))"],
  ["a sector's bar upside down", "const m = Math.max(...xs.map(Math.abs)) || 1; return (v) => zero - (v / m) * unit;", "const m = Math.max(...xs.map(Math.abs)) || 1; return (v) => zero - (Math.abs(v) / m) * unit;"],
  ["premium beside its stocks and never against them", "return N(v === null ? rows[t][2] : v / 1e6);", "return N(-(v === null ? rows[t][2] : v / 1e6));"],
  ["the release on the next day", "const at = days.findIndex((d) => d.r && d.r[0] === due)", "const at = days.findIndex((d) => d.r && d.r[0] === due) + 1"],
  ["a strip that does not sum", "const w = (q.share / most) * W, g = c.mark(q.ids", "const w = (q.share / most) * W * 0.9, g = c.mark(q.ids"],
  ["the correlation in points", "X = (v) => clamp(v, 0, 1) * W, now", "X = (v) => clamp(v * 0.9, 0, 1) * W, now"],
  ["a cited figure with no mark", "if (own.length) marks.push({ ids: own, x, y });", "if (own.length > 1) marks.push({ ids: own, x, y });"],
  ["labels that ignore one another", "&& !held.some((q) => b[0] < q[2] + 4 && b[2] > q[0] - 4 && b[1] < q[3] + 1 && b[3] > q[1] - 1);", ";"],
  ["labels laid across the curve", " || !clear([x0, ty - 9, x1, ty + 2])", ""],
  ["labels laid across the lit bars", "for (const i of lit) stand(X(i), dayAt(i));\n    if (paired && t >= 0 && rows[t][2] !== null) stand(XN(t), netAt());", "void stand;"],
  ["labels struck through by the gap they name", "c.keep(x, y0, x, y1);", ""],
  ["a figure of its own", "said: (c.said(\"breadth.fiveCap\") || F.pct(art.five.cap, 0)) + \" of the value\"", "said: \"33% of the value\""],
  ["a fund at its neighbour's place", "place = c.v(ids[1]), usd", "place = c.v(\"funds.spyPlace\"), usd"],
  ["a usual band twice as wide", "x: f1(X(-1)), y: 0, width: f1(X(1) - X(-1))", "x: f1(X(-2)), y: 0, width: f1(X(2) - X(-2))"],
  ["redemptions in the ink of new shares", "tone: toneOf(usd ?? sum ?? 0)", "tone: toneOf(Math.abs(usd ?? sum ?? 0))"],
  ["the median off the middle", "const x = t.X(0.5), y = t.Y(10 * mid)", "const x = t.X(0.4), y = t.Y(10 * mid)"],
  ["groups on a scale that starts anywhere", "const x = X(1e4 * far), g = c.mark([\"groups.far\"", "const x = X(1.4e4 * far), g = c.mark([\"groups.far\""],
];
for (const [name, from, to] of PLANTS) {
  if (to === undefined) continue;
  let bad = null;
  try { bad = battery([[from, to]]); } catch (e) { ok(false, "plant did not apply: " + name + ": " + e.message); continue; }
  ok(bad.out.length > 0, "a planted wrong build passed: " + name);
}

if (fails.length) { console.log("\u2717 flows-market-art: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 40).join("\n  ")); process.exit(1); }
console.log("\u2713 flows-market-art: " + checks + " checks, " + PLANTS.filter((p) => p[2] !== undefined).length + " planted wrong builds each failed: fifteen pictures over " + WORLD.length + " synthetic markets at four sizes, every cited figure marked at its own value on the picture's own scale, no label over another or outside, and no figure that is not a fact's");
