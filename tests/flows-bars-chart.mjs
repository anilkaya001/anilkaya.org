import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { applyTransforms } from "./truth/mutants.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const IND = "assets/js/flows-bars-ind.js";
const SRC = "assets/js/flows-bars.js";

let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, tol = 1e-9) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

function hook(transforms = []) {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(ROOT, IND), "utf8"), ctx, { filename: IND });
  vm.runInContext(applyTransforms(fs.readFileSync(path.join(ROOT, SRC), "utf8"), transforms, SRC), ctx, { filename: SRC });
  if (!ctx.__FlowsBarsTest || !ctx.__FlowsBarsIndTest) throw new Error("the chart bound no test hook where there is no document");
  return { B: ctx.__FlowsBarsTest, K: ctx.__FlowsBarsIndTest };
}

const at = (iso) => Date.parse(iso) / 1000;
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function series(n, seed, start = 100) {
  const r = rng(seed), b = { unit: "day", n, t: [], o: [], h: [], l: [], c: [], v: [], m: null, hidden: 0 };
  let px = start;
  for (let i = 0; i < n; i++) {
    const o = px * (1 + (r() - 0.5) * 0.012), c = Math.max(0.1, o * (1 + (r() - 0.5) * 0.04)), h = Math.max(o, c) * (1 + r() * 0.01), l = Math.min(o, c) * (1 - r() * 0.01);
    b.t.push(at("2026-01-05T00:00:00Z") + i * 86400); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(i % 7 === 3 ? null : Math.round(1000 + r() * 9000));
    px = c;
  }
  return b;
}
const days = (list) => ({ unit: "day", n: list.length, t: list.map((d) => at(d + "T00:00:00Z")) });
const stamps = (list) => ({ unit: "bar", n: list.length, t: list.map(at) });

function battery({ B, K }) {
  const bad = [];
  let rules = 0;
  const rule = (name, fn) => { rules++; let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const G = B.GEO;
  rule("the stated measures: the axis, the volume share, the margin, the least and the opening width", () => JSON.stringify(plain(G)) === JSON.stringify({ AXIS: 62, FOOT: 22, PANE: 96, PANES: 0.55, SLIM: 40, KEEP: 110, VOL: 0.18, PAD: 0.06, MIN: 20, OPEN: 130, RIGHT: 3, BODY: 0.68, THIN: 3, TICK: 64, ROW: 34, GAP: 44, ROWS: 200, BACK: 26, WEEKS: 14, SLOT: 18, HOUR: 9, WEEK: 24, NEAR: 1.9, FAR: 2.5, WIDE: 900, WAIT: 600, LOST: 8000 }) && B.DEFAULTS === "sma:20,sma:50" && B.PALETTE.length === K.MAX);

  const P = { unit: "bar", n: 6, t: [1, 2, 3, 4, 5, 6], o: [1, 2, 3, 4, 5, 6], h: [1, 2, 3, 4, 5, 6], l: [1, 2, 3, 4, 5, 6], c: [1, 2, 3, 4, 5, 6], vol: [9, 8, null, 6, 5, 4], m: [1, 0, 0, 3, 2, 2] };
  rule("with extended hours off, regular bars and bars of no stated phase stay and the rest are counted", () => { const s = plain(B.shown(P, false)); return s.n === 3 && s.hidden === 3 && JSON.stringify(s.c) === "[2,3,4]" && JSON.stringify(s.v) === "[8,null,6]" && JSON.stringify(s.m) === "[0,0,3]"; });
  rule("with extended hours on, every bar is drawn", () => { const s = plain(B.shown(P, true)); return s.n === 6 && s.hidden === 0 && JSON.stringify(s.m) === "[1,0,0,3,2,2]"; });
  rule("daily bars have no phase and none is hidden", () => { const s = plain(B.shown({ ...P, unit: "day", m: null }, false)); return s.n === 6 && s.hidden === 0 && s.m === null; });

  rule("a session runs from the pre-market to the after-hours, past midnight UTC", () => {
    const k = plain(B.sessionKeys(stamps(["2026-12-03T14:30:00Z", "2026-12-04T00:30:00Z", "2026-12-04T09:00:00Z", "2026-12-04T20:45:00Z", "2026-07-06T08:00:00Z", "2026-07-06T23:45:00Z", "2026-07-07T08:00:00Z"])));
    return k[0] === k[1] && k[2] === k[1] + 1 && k[3] === k[2] && k[4] === k[5] && k[6] === k[5] + 1;
  });
  rule("each daily bar is its own session", () => JSON.stringify(plain(B.sessionKeys(days(["2026-12-03", "2026-12-04"])))) === "[0,1]");

  rule("a view is at least twenty bars, at most every bar and the margin, and never leaves them", () => {
    const n = 500, most = n + G.RIGHT;
    const a = B.clampView({ from: 100, to: 105 }, n), b = B.clampView({ from: -50, to: 50 }, n), c = B.clampView({ from: 480, to: 600 }, n), d = B.clampView({ from: -900, to: 900 }, n), e = B.clampView({ from: 0, to: 1 }, 1);
    return near(a.to - a.from, G.MIN) && a.from === 100 && b.from === 0 && near(b.to, 100) && near(c.to, most) && near(c.to - c.from, 120) && d.from === 0 && near(d.to, most) && e.from === 0 && near(e.to, 1 + G.RIGHT);
  });
  rule("the chart opens on the newest bars with a margin to their right", () => { const a = B.openView(500), b = B.openView(50), c = B.openView(1); return a.from === 500 - G.OPEN && a.to === 500 + G.RIGHT && b.from === 0 && b.to === 50 + G.RIGHT && c.from === 0 && c.to === 1 + G.RIGHT; });
  rule("a zoom keeps the bar under the pointer where it is", () => {
    const v = { from: 200, to: 300 }, z = B.zoomView(v, 500, 0.5, 260), out = B.zoomView(v, 500, 2, 260);
    return near((260 - z.from) / (z.to - z.from), 0.6) && near(z.to - z.from, 50) && near((260 - out.from) / (out.to - out.from), 0.6) && near(out.to - out.from, 200) && near(B.zoomView(v, 500, 0.01, 260).to - B.zoomView(v, 500, 0.01, 260).from, G.MIN);
  });
  rule("a pan moves the view by whole bars and stops at either end with its width kept", () => {
    const v = { from: 200, to: 300 }, a = B.panView(v, 500, -30), b = B.panView(v, 500, -900), c = B.panView(v, 500, 900);
    return a.from === 170 && a.to === 270 && b.from === 0 && b.to === 100 && c.to === 500 + G.RIGHT && near(c.to - c.from, 100);
  });

  rule("the price pane keeps its room: volume is its lowest part, panes stack to the time axis", () => {
    const a = B.layout(1288, 450, 0), b = B.layout(1288, 450, 2), body = 450 - G.FOOT, each = Math.min(G.PANE, Math.floor((body * G.PANES) / 2)), priceH = body - 2 * each, volH = Math.round(priceH * G.VOL);
    return a.x1 === 1288 - G.AXIS && a.panes.length === 0 && a.vol.y1 === body && a.vol.y0 === body - Math.round(body * G.VOL) && a.price.y1 === a.vol.y0 - 4 && a.foot.y0 === body && a.dropped === 0
      && b.panes.length === 2 && b.panes[0].y0 === priceH && b.panes[0].y1 === priceH + each && b.panes[1].y1 === body && b.vol.y1 === priceH && b.vol.y0 === priceH - volH && b.price.y1 === priceH - volH - 4;
  });
  rule("a pane that has no room is counted, not squeezed", () => { const c = B.layout(600, 260, 5), body = 260 - G.FOOT, fit = Math.floor((body - G.KEEP) / G.SLIM), tall = B.layout(900, 900, 3); return fit === 3 && c.panes.length === 3 && c.dropped === 2 && c.panes.every((p) => p.y1 - p.y0 >= G.SLIM) && c.vol.y1 >= G.KEEP && c.panes[2].y1 === body && tall.panes.every((p) => p.y1 - p.y0 === G.PANE) && tall.dropped === 0; });

  const S = series(60, 4);
  S.v[55] = 5e6;
  rule("the price scale covers the bars in view and the lines over them, with a margin", () => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 10; i < 40; i++) { lo = Math.min(lo, S.l[i]); hi = Math.max(hi, S.h[i]); }
    const d = B.domain(S, 10, 40, []), over = new Array(60).fill(null); over[20] = hi + 50; over[5] = hi + 500;
    const e = B.domain(S, 10, 40, [over]), pad = (hi + 50 - lo) * G.PAD;
    return near(d[0], lo - (hi - lo) * G.PAD) && near(d[1], hi + (hi - lo) * G.PAD) && near(e[1], hi + 50 + pad) && near(e[0], lo - pad) && B.domain(S, 10, 10, []) === null;
  });
  rule("a flat price still has a scale", () => { const f = { l: [5, 5], h: [5, 5] }, d = B.domain(f, 0, 2, []); return d[0] < 5 && d[1] > 5 && near(d[1] - d[0], 0.1); });
  rule("axis steps are 1, 2, 2.5 or 5 times a power of ten, with the decimals the step needs", () => {
    const a = plain(B.ticks(100, 200, 5)), b = plain(B.ticks(1, 1.5, 5)), c = plain(B.ticks(0, 0.03, 3)), d = plain(B.ticks(0, 10, 4)), e = plain(B.ticks(187.2, 189.9, 4));
    return a.step === 20 && a.dp === 0 && JSON.stringify(a.values) === "[100,120,140,160,180,200]" && near(b.step, 0.1) && b.dp === 1 && b.values.length === 6 && near(b.values[5], 1.5) && near(c.step, 0.01) && c.dp === 2 && c.values.length === 4
      && d.step === 2.5 && d.dp === 1 && JSON.stringify(d.values) === "[0,2.5,5,7.5,10]" && e.step === 1 && e.dp === 0 && JSON.stringify(e.values) === "[188,189]" && plain(B.ticks(5, 5, 4)).values.length === 0;
  });

  rule("daily ticks rank a new year above a new month above a new week above a day", () => {
    const rk = plain(B.ranks(days(["2026-12-28", "2026-12-29", "2026-12-31", "2027-01-04", "2027-01-05", "2027-01-11", "2027-02-01", "2027-02-02"]), false));
    return JSON.stringify(rk.map((x) => x.r)) === "[2,3,3,0,3,2,1,3]" && JSON.stringify(rk.map((x) => x.label)) === JSON.stringify(["28", "29", "31", "2027", "5", "11", "Feb", "2"]) && rk.every((x) => x.start === false);
  });
  rule("a week starts on Monday, and every weekly bar is a week", () => {
    const rk = plain(B.ranks(days(["2026-12-04", "2026-12-06", "2026-12-07", "2026-12-08"]), false)), wk = plain(B.ranks(days(["2026-12-07", "2026-12-14", "2026-12-21"]), true));
    return JSON.stringify(rk.map((x) => x.r)) === "[2,3,2,3]" && JSON.stringify(wk.map((x) => x.r)) === "[2,2,2]";
  });
  rule("intraday ticks mark a session's first bar with its date and the hours in TRT", () => {
    const rk = plain(B.ranks(stamps(["2026-12-03T14:30:00Z", "2026-12-03T14:45:00Z", "2026-12-03T15:00:00Z", "2026-12-03T16:00:00Z", "2026-12-04T00:30:00Z", "2026-12-04T09:00:00Z", "2026-12-04T12:00:00Z", "2026-12-31T09:00:00Z", "2027-01-04T09:00:00Z"]), false));
    return JSON.stringify(rk.map((x) => x.r)) === "[2,5,3,4,5,2,3,2,0]" && JSON.stringify(rk.map((x) => x.label)) === JSON.stringify(["Dec 3", "", "18:00", "19:00", "", "Dec 4", "15:00", "Dec 31", "Jan 4"]) && JSON.stringify(rk.map((x) => x.start)) === "[true,false,false,false,false,true,false,true,true]";
  });
  const longIntra = (() => { const list = []; for (let d = 1; d <= 3; d++) for (let q = 0; q < 26; q++) list.push(new Date(Date.parse("2026-12-0" + d + "T14:30:00Z") + q * 900000).toISOString().replace(".000Z", "Z")); return stamps(list); })();
  rule("time labels keep their distance, a session's date wins over an hour beside it, and they read left to right", () => {
    const rk = B.ranks(longIntra, false), view = { from: 0, to: 78 }, px = 10, out = plain(B.timeTicks(rk, view, px, 12));
    const xs = out.map((t) => t.x), starts = out.filter((t) => t.label.startsWith("Dec")).map((t) => t.i);
    return out.length >= 6 && xs.every((x, j) => j === 0 || x - xs[j - 1] >= G.GAP) && JSON.stringify(starts) === "[0,26,52]" && out.every((t, j) => j === 0 || t.i > out[j - 1].i) && out.every((t) => near(t.x, (t.i + 0.5 - view.from) * px)) && out.filter((t) => t.strong).length === 3;
  });
  rule("a narrow axis thins its coarsest marks and never goes blank", () => {
    const list = [];
    for (let t = Date.parse("2026-06-12T00:00:00Z"); list.length < 133; t += 86400000) if (new Date(t).getUTCDay() % 6) list.push(new Date(t).toISOString().slice(0, 10));
    const at = (w) => plain(B.timeTicks(B.ranks(days(list), false), { from: 0, to: 133 }, w / 133, 2)).map((t) => [t.label, t.x]);
    return at(272).length === 4 && at(160).length === 3 && [272, 160].every((w) => at(w).every(([label, x], j, all) => /^[A-Z][a-z]{2}$/.test(label) && (!j || x - all[j - 1][1] >= G.GAP)));
  });
  rule("with little room only the coarsest marks are kept", () => {
    const rk = B.ranks(longIntra, false), few = plain(B.timeTicks(rk, { from: 0, to: 78 }, 10, 3)), many = plain(B.timeTicks(rk, { from: 0, to: 78 }, 10, 40));
    return few.length === 3 && few.every((t) => t.label.startsWith("Dec")) && many.length > few.length && many.some((t) => /:00$/.test(t.label));
  });

  rule("a bar's change is against the close before it, and the first bar has none", () => { const r1 = B.reading(S, 5), r0 = B.reading(S, 0); return near(r1.chg, S.c[5] - S.c[4]) && near(r1.pct, S.c[5] / S.c[4] - 1) && r1.up === (S.c[5] >= S.o[5]) && r0.chg === null && r0.pct === null && B.reading(S, 60) === null && B.reading(S, -1) === null && B.reading(S, 1.5) === null; });
  rule("a line breaks where it has no value and where it is told to", () => {
    const X = (i) => i * 10, Y = (v) => v, a = plain(B.segments([1, 2, null, 4, 5, 6], 0, 6, X, Y)), b = plain(B.segments([1, 2, 3, 4, 5, 6], 0, 6, X, Y, (i) => i === 3)), c = plain(B.segments([1, 2, 3, 4, 5, 6], 2, 4, X, Y));
    return JSON.stringify(a) === "[[[0,1],[10,2]],[[30,4],[40,5],[50,6]]]" && b.length === 2 && b[0].length === 3 && b[1][0][0] === 30 && JSON.stringify(c) === "[[[10,2],[20,3],[30,4],[40,5]]]";
  });

  const L = B.layout(900, 420, 2), view = { from: 10, to: 50 };
  const rkS = B.ranks(S, false), dayS = B.sessionKeys(S);
  const mk = (id, params, k) => ({ it: { id, params }, spec: K.byId(id), key: K.keyOf({ id, params }), color: B.PALETTE[k], data: K.compute(id, S, dayS, params) });
  const inds = [mk("sma", [5], 0), mk("rsi", [14], 1), mk("macd", [3, 6, 4], 2), mk("atr", [14], 3)];
  let F = null;
  try { F = B.frame(S, view, L, inds, rkS); } catch { F = null; }
  const px = (L.x1 - L.x0) / 40, X = (i) => L.x0 + (i + 0.5 - 10) * px;
  rule("a candle stands at the middle of its bar's slot and at its prices on one straight scale", () => {
    const Y = (v) => L.price.y0 + ((F.dom[1] - v) / (F.dom[1] - F.dom[0])) * (L.price.y1 - L.price.y0);
    return F.i0 === 10 && F.i1 === 50 && near(F.px, px) && F.candles.length === 40 && F.candles.every((c) => near(c.x, X(c.i)) && near(c.o, Y(S.o[c.i])) && near(c.h, Y(S.h[c.i])) && near(c.l, Y(S.l[c.i])) && near(c.c, Y(S.c[c.i])) && c.up === (S.c[c.i] >= S.o[c.i]) && c.h <= c.l)
      && F.w === Math.max(1, Math.floor(px * G.BODY)) && F.thin === false && near(F.last.v, S.c[59]) && near(F.last.y, Y(S.c[59]));
  });
  rule("a higher price is drawn higher", () => { const hiI = F.candles.reduce((a, c) => (S.h[c.i] > S.h[a.i] ? c : a)), loI = F.candles.reduce((a, c) => (S.l[c.i] < S.l[a.i] ? c : a)); return hiI.h < loI.l && hiI.h >= L.price.y0 - 1e-9 && loI.l <= L.price.y1 + 1e-9; });
  rule("volume is scaled to the largest bar in view, and a bar with no volume has no bar", () => {
    let vmax = 0; for (let i = 10; i < 50; i++) if (S.v[i] !== null && S.v[i] > vmax) vmax = S.v[i];
    const room = L.vol.y1 - L.vol.y0 - 2, withVol = []; for (let i = 10; i < 50; i++) if (S.v[i] !== null) withVol.push(i);
    return F.vmax === vmax && JSON.stringify(F.vol.map((v) => v.i)) === JSON.stringify(withVol) && F.vol.every((v) => near(v.h, (S.v[v.i] / vmax) * room) && near(v.y, L.vol.y1 - v.h) && near(v.x, X(v.i))) && F.vol.some((v) => near(v.h, room));
  });
  rule("a line over the price is drawn on the price scale", () => {
    const Y = (v) => L.price.y0 + ((F.dom[1] - v) / (F.dom[1] - F.dom[0])) * (L.price.y1 - L.price.y0), line = inds[0].data.lines.sma, seg = F.overlays[0].segs.sma;
    return F.overlays.length === 1 && F.overlays[0].key === "sma:5" && seg.length === 1 && seg[0].length === 42 && seg[0].every(([x, y], j) => near(x, X(9 + j)) && near(y, Y(line[9 + j])));
  });
  rule("a pane of its own keeps its scale: zero to a hundred with its two lines, or its own range with zero in it", () => {
    const rsi = F.panes[0], macd = F.panes[1], top = (p) => p.y0 + 16, bot = (p) => p.y1 - 4, PY = (p, v) => top(p) + ((p.hi - v) / (p.hi - p.lo)) * (bot(p) - top(p));
    const hist = inds[2].data.bars.hist, inView = []; for (let i = 10; i < 50; i++) if (hist[i] !== null) inView.push(i);
    return F.panes.length === 2 && rsi.key === "rsi:14" && rsi.lo === 0 && rsi.hi === 100 && JSON.stringify(rsi.band.map((g) => g.v)) === "[30,70]" && rsi.band.every((g) => near(g.y, PY(rsi, g.v))) && rsi.zero === null && rsi.hist.length === 0
      && macd.key === "macd:3-6-4" && macd.lo <= 0 && macd.hi >= 0 && near(macd.zero, PY(macd, 0)) && JSON.stringify(macd.hist.map((q) => q.i)) === JSON.stringify(inView) && macd.hist.every((q) => near(q.y0, PY(macd, 0)) && near(q.y1, PY(macd, hist[q.i])) && q.up === (hist[q.i] >= 0))
      && rsi.segs.rsi[0].every(([x, y], j, all) => y >= top(rsi) - 1e-9 && y <= bot(rsi) + 1e-9 && (j === 0 || x > all[j - 1][0]));
  });
  rule("a histogram is measured from zero even when every bar is above it", () => {
    const up = { it: { id: "macd", params: [] }, spec: { id: "macd", pane: "own" }, key: "up", color: B.PALETTE[0], data: { lines: { a: new Array(60).fill(5) }, bars: { hist: new Array(60).fill(2) } } };
    const p = B.frame(S, view, L, [up], rkS).panes[0];
    return p.lo <= 0 && p.hi >= 5 && near(p.zero, p.y0 + 16 + ((p.hi - 0) / (p.hi - p.lo)) * (p.y1 - 4 - p.y0 - 16)) && p.hist.every((q) => q.y1 < q.y0);
  });
  rule("the card's levels are lines at their own prices, and one outside the prices in view is not drawn", () => {
    const mid = (F.dom[0] + F.dom[1]) / 2, Y = (v) => L.price.y0 + ((F.dom[1] - v) / (F.dom[1] - F.dom[0])) * (L.price.y1 - L.price.y0);
    const lv = B.frame(S, view, L, [], rkS, [{ kind: "call_wall", label: "Call wall", px: mid }, { kind: "gamma_flip", label: "Flip", px: F.dom[1] * 3 }, { kind: "zzz", label: "x", px: mid }, { kind: "put_wall", label: "Put wall", px: null }, null]).levels;
    return lv.length === 1 && lv[0].kind === "call_wall" && lv[0].label === "Call wall" && near(lv[0].y, Y(mid)) && B.frame(S, view, L, [], rkS).levels.length === 0 && JSON.stringify(Object.keys(B.LEVELS)) === JSON.stringify(["call_wall", "put_wall", "max_pain", "gamma_flip"]);
  });
  rule("an indicator past the panes that fit is not drawn", () => F.panes.every((p) => p.key !== "atr:14") && L.panes.length === 2);
  rule("price labels sit inside the price pane on round steps, to the cent", () => F.dp === 2 && F.yTicks.length >= 2 && F.yTicks.every((t) => t.y >= L.price.y0 - 1 && t.y <= L.price.y1 + 1) && F.yTicks.every((t, j) => j === 0 || near(t.v - F.yTicks[j - 1].v, F.yTicks[1].v - F.yTicks[0].v, 1e-6)));
  rule("a price under a dollar is read to four places", () => { const cheap = series(60, 9, 0.4); return B.frame(cheap, view, L, [], B.ranks(cheap, false)).dp === 4; });
  rule("many bars in little room are drawn as lines", () => { const big = series(600, 2), f = B.frame(big, { from: 0, to: 603 }, L, [], B.ranks(big, false)); return f.thin === true && f.w === 1 && f.candles.length === 600; });
  const I = (() => { const b = { unit: "bar", n: 8, t: ["2026-12-03T14:00:00Z", "2026-12-03T14:15:00Z", "2026-12-03T14:30:00Z", "2026-12-03T14:45:00Z", "2026-12-03T21:00:00Z", "2026-12-03T21:15:00Z", "2026-12-04T09:00:00Z", "2026-12-04T14:30:00Z"].map(at), o: [], h: [], l: [], c: [], v: [], m: [1, 1, 0, 0, 2, 2, 1, 0], hidden: 0 }; for (let i = 0; i < 8; i++) { b.o.push(10 + i); b.h.push(11 + i); b.l.push(9 + i); b.c.push(10.5 + i); b.v.push(100); } return b; })();
  rule("bars outside regular hours are shaded as runs, and a new session is marked where it starts", () => {
    const Li = B.layout(900, 300, 0), v = { from: 0, to: 20 }, f = B.frame(I, v, Li, [], B.ranks(I, false)), p = (Li.x1 - Li.x0) / 20, x = (i) => Li.x0 + (i + 0.5) * p;
    return f.ext.length === 2 && near(f.ext[0][0], x(0) - p / 2) && near(f.ext[0][1], x(1) + p / 2) && near(f.ext[1][0], x(4) - p / 2) && near(f.ext[1][1], x(6) + p / 2) && f.sessions.length === 1 && near(f.sessions[0], x(6) - p / 2);
  });
  rule("the session average starts a new line at each session", () => {
    const Li = B.layout(900, 300, 0), day = B.sessionKeys(I), it = { it: { id: "vwap", params: [] }, spec: K.byId("vwap"), key: "vwap", color: B.PALETTE[0], data: K.compute("vwap", I, day, []) };
    const f = B.frame(I, { from: 0, to: 20 }, Li, [it], B.ranks(I, false));
    return f.overlays[0].segs.vwap.length === 2 && f.overlays[0].segs.vwap[0].length === 6 && f.overlays[0].segs.vwap[1].length === 2;
  });
  rule("the bar under a point is the one whose slot holds it", () => { for (let i = 10; i < 50; i++) if (B.barAt(view, L, 60, X(i)) !== i || B.barAt(view, L, 60, X(i) - px * 0.49) !== i || B.barAt(view, L, 60, X(i) + px * 0.49) !== i) return false; return B.barAt(view, L, 60, -500) === 0 && B.barAt({ from: 40, to: 80 }, L, 60, L.x1) === 59; });

  rule("what the reader chose is kept as text and read back the same", () => {
    const text = B.prefText("15m", true, K.decode("sma:20,rsi:14"), K.encode), back = B.prefOf(text, K.decode);
    return text === "15m|1|sma:20,rsi:14" && back.tf === "15m" && back.ext === true && K.encode(back.list) === "sma:20,rsi:14";
  });
  rule("with nothing kept the chart opens daily, regular hours, on its two default lines", () => { const p = B.prefOf("", K.decode), q = B.prefOf(null, K.decode); return p.tf === "1d" && p.ext === false && K.encode(p.list) === B.DEFAULTS && q.tf === "1d" && K.encode(q.list) === B.DEFAULTS; });
  rule("an emptied list stays empty, and a size that does not exist is the daily one", () => { const p = B.prefOf("1h|0|", K.decode), q = B.prefOf("9z|1|sma:20", K.decode); return p.tf === "1h" && p.list.length === 0 && q.tf === "1d" && q.ext === true && K.encode(q.list) === "sma:20"; });
  rule("the six sizes are the route's, each with its length in seconds", () => JSON.stringify(B.SIZES.map((s) => s[0])) === JSON.stringify(["5m", "15m", "1h", "4h", "1d", "1w"]) && JSON.stringify(plain(B.SECONDS)) === JSON.stringify({ "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400, "1w": 604800 }) && B.SIZES.every(([k]) => typeof B.SAID[k] === "string"));
  return Object.assign(bad, { rules });
}

const KIT = hook();
const passed = battery(KIT);
eq([...passed], [], "the chart's model passes every rule: phases, sessions, the view, the layout, scales, ticks, the frame's geometry and the kept choices");
checks += passed.rules - 1;

const { BARS } = await import("../shared/flows-bars.js");
eq(plain(KIT.B.SIZES.map((s) => s[0])), plain(BARS.ORDER), "the page offers exactly the sizes the route serves");
eq(plain(KIT.B.SECONDS), Object.fromEntries(BARS.ORDER.map((k) => [k, BARS.TFS[k].seconds])), "with the route's own bar lengths");

const src = fs.readFileSync(path.join(ROOT, SRC), "utf8");
ok(/^\(\(\) => \{\n {2}"use strict";/.test(src), "the chart is a strict closure");
ok(!/\.toFixed\(|\.toPrecision\(|toLocaleString|Intl\.NumberFormat/.test(src), "every figure is printed through the shared formatters");
ok(!/localStorage|sessionStorage|indexedDB|innerHTML|insertAdjacentHTML|document\.write/.test(src), "it keeps nothing in browser storage and writes text, never markup");
eq([...src.matchAll(/fetch\((.+?), \{/g)].map((m) => m[1]), ['"/api/flows/bars?t=" + encodeURIComponent(ticker) + "&tf=" + tf'], "its one request is the bars route, with the ticker encoded");
ok(/"fx_bars=" \+ encodeURIComponent\(/.test(src) && /; Path=\/flows; Max-Age=31536000; SameSite=Lax"/.test(src), "its one cookie is a first-party preference under the Flows path");
ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(src), "it holds no colour of its own: every one is a token");
const css = fs.readFileSync(path.join(ROOT, "assets/css/flows-bars.css"), "utf8");
ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|\/\*/.test(css), "nor does its sheet, which carries no comment");

const PLANTS = [
  ["extended hours off drops a bar of no stated phase", ["if (!intraday || ext || p.m[i] === 0 || p.m[i] === 3) keep.push(i);", "if (!intraday || ext || p.m[i] === 0) keep.push(i);"]],
  ["extended hours off keeps the pre-market", ["if (!intraday || ext || p.m[i] === 0 || p.m[i] === 3) keep.push(i);", "if (!intraday || ext || p.m[i] <= 1 || p.m[i] === 3) keep.push(i);"]],
  ["a session cut at midnight UTC", ["const SESSION = 14400;", "const SESSION = 0;"]],
  ["a view allowed past the margin", ["    if (from + span > most) from = most - span;\n", ""]],
  ["a view with no least width", ["const span = Math.min(Math.max(v.to - v.from, Math.min(GEO.MIN, most)), most);", "const span = Math.min(Math.max(v.to - v.from, 1), most);"]],
  ["a zoom about the view's left edge", ["clampView({ from: at - (at - v.from) * factor, to: at + (v.to - at) * factor }, n, pad);", "clampView({ from: v.from, to: v.from + (v.to - v.from) * factor }, n, pad);"]],
  ["a pan that stretches the view at the edge", ["const panView = (v, n, by, pad) => clampView({ from: v.from + by, to: v.to + by }, n, pad);", "const panView = (v, n, by, pad) => clampView({ from: Math.max(0, v.from + by), to: v.to + by }, n, pad);"]],
  ["panes squeezed in whatever the room", ["const fit = Math.min(own, Math.max(0, Math.floor((body - GEO.KEEP) / GEO.SLIM)));", "const fit = own;"]],
  ["volume given a third of the price pane", ["VOL: 0.18,", "VOL: 0.33,"]],
  ["a scale that ignores the lines over the price", ["for (const line of lines) for (let i = i0; i < i1; i++) { const v = line[i]; if (fin(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }\n    if (!(hi >= lo)) return null;\n    const pad = hi > lo ? (hi - lo) * GEO.PAD", "if (!(hi >= lo)) return null;\n    const pad = hi > lo ? (hi - lo) * GEO.PAD"]],
  ["a scale with no margin", ["const pad = hi > lo ? (hi - lo) * GEO.PAD : Math.abs(hi) * 0.01 || 1;", "const pad = hi > lo ? 0 : Math.abs(hi) * 0.01 || 1;"]],
  ["axis steps with no 2.5", ["r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10", "r <= 2 ? 2 : r <= 5 ? 5 : 10"]],
  ["axis decimals always none", ["    while (dp < 6 && Math.abs(step * Math.pow(10, dp) - Math.round(step * Math.pow(10, dp))) > 1e-9) dp++;\n", ""]],
  ["a week that starts on Sunday", ["const week = (k) => Math.floor((k + 3) / 7);", "const week = (k) => Math.floor((k + 4) / 7);"]],
  ["hour marks on the UTC clock", ["const TRT = 10800;", "const TRT = 0;"]],
  ["a session's first bar not marked", ["start: b.unit === \"bar\" && (!p || a.k !== p.k) };", "start: false };"]],
  ["a new month ranked with the days", ["else if (p && a.m !== p.m) { r = 1; label = MON[a.m]; }", "else if (p && a.m !== p.m) { r = 3; label = MON[a.m]; }"]],
  ["time labels with no distance kept", ["const far = (x) => out.every((t) => Math.abs(t.x - x) >= GEO.GAP);", "const far = () => true;"]],
  ["time labels placed in bar order, so an hour can take a session's place", ["        if (rk[i].r !== r) continue;\n", "        if (rk[i].r > level || r !== 0) continue;\n"]],
  ["always the finest time marks", ["      if (n <= room) { level = L; break; }", "      if (n >= 0) { level = L; break; }"]],
  ["an axis left blank when its coarsest marks are too many", ["    while (level < 4 && marks(level) < 2) level++;\n", ""]],
  ["a bar's change against its own open", ["chg: prev === null ? null : b.c[i] - prev, pct: prev === null ? null : b.c[i] / prev - 1,", "chg: prev === null ? null : b.c[i] - b.o[i], pct: prev === null ? null : b.c[i] / b.o[i] - 1,"]],
  ["a line joined across a missing value", ["if (!fin(line[i])) { cur = null; continue; }", "if (!fin(line[i])) continue;"]],
  ["a line that ignores where it is told to break", ["if (!cur || (cut && cut(i))) { cur = []; out.push(cur); }", "if (!cur) { cur = []; out.push(cur); }"]],
  ["a candle at the left edge of its slot", ["const X = (i) => L.x0 + (i + 0.5 - view.from) * px;", "const X = (i) => L.x0 + (i - view.from) * px;"]],
  ["a price scale upside down", ["const Y = (v) => L.price.y0 + ((dom[1] - v) / (dom[1] - dom[0])) * (L.price.y1 - L.price.y0);", "const Y = (v) => L.price.y0 + ((v - dom[0]) / (dom[1] - dom[0])) * (L.price.y1 - L.price.y0);"]],
  ["volume scaled to every bar, in view or not", ["for (let i = i0; i < i1; i++) if (fin(b.v[i]) && b.v[i] > vmax) vmax = b.v[i];", "for (let i = 0; i < b.n; i++) if (fin(b.v[i]) && b.v[i] > vmax) vmax = b.v[i];"]],
  ["a bar with no volume drawn as an empty bar", ["if (fin(b.v[i]) && vmax > 0) { const hh = (b.v[i] / vmax) * volH;", "if (vmax > 0) { const hh = ((b.v[i] || 0) / vmax) * volH;"]],
  ["every bar shaded as outside regular hours", ["const outside = !!b.m && (b.m[i] === 1 || b.m[i] === 2);", "const outside = !!b.m && b.m[i] !== 3;"]],
  ["a shaded run started again at every bar", ["if (outside) { if (run) run[1] = x + px / 2; else {", "if (outside) { if (run && false) run[1] = x + px / 2; else {"]],
  ["a pane of fixed range scaled to its line", ["if (it.spec.range) { lo = it.spec.range[0]; hi = it.spec.range[1]; }\n      else if (!empty)", "if (!empty)"]],
  ["a histogram whose scale leaves zero out", ["if (it.data.bars) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }", "if (it.data.bars) { lo = Math.min(lo, lo); }"]],
  ["an indicator drawn though it has no pane", ["const own = inds.filter((it) => it.spec.pane === \"own\" && it.data).slice(0, L.panes.length);", "const own = inds.filter((it) => it.spec.pane === \"own\" && it.data);"]],
  ["the bar under a point taken by rounding", ["Math.floor(view.from + ((x - L.x0) / (L.x1 - L.x0)) * (view.to - view.from))", "Math.round(view.from + ((x - L.x0) / (L.x1 - L.x0)) * (view.to - view.from))"]],
  ["an emptied list filled with the defaults again", ["list: decode(text ? parts[2] || \"\" : DEFAULTS), pick", "list: decode(parts[2] || DEFAULTS), pick"]],
  ["a level drawn though it is outside the prices in view", [".filter((l) => l.y >= L.price.y0 && l.y <= L.price.y1),", ".filter((l) => l.y === l.y),"]],
  ["a level of no known kind drawn", ["Object.prototype.hasOwnProperty.call(LEVELS, l.kind) && fin(l.px)", "fin(l.px)"]],
  ["candles kept wide however little room", ["thin = px < GEO.THIN;", "thin = false;"]],
];
const seen = new Set();
for (const [name, ...transforms] of PLANTS) {
  assert.ok(!seen.has(name), "a planted build is listed once: " + name);
  seen.add(name);
  let failed;
  try { failed = battery(hook(transforms)); } catch (e) { assert.fail(`PLANTED WRONG BUILD FAILS BY A RULE, NOT BY A CRASH: ${name} (${e.message})`); }
  assert.ok(failed.length > 0, `PLANTED WRONG BUILD FAILS: ${name} (nothing was reported)`);
  planted++;
}

console.log(`✓ flows-bars-chart: ${checks} assertions, ${planted} planted wrong builds each failed`);
