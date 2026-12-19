import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { launch } from "./lib/browser.mjs";
import { openMarket, alertsFixture, universeFixture, SESSION } from "./lib/market-fixtures.mjs";
import * as L from "../shared/flows-floor-funds.js";
import { nightlyFunds, liveFunds, marketFallback } from "./lib/funds-fixtures.mjs";
import { FUNDS_FAKE_EMPTY_ROOT } from "../scripts/flows-legs/funds-fake.mjs";
import { sweepAggregate } from "../shared/flows-sweep.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-market-floor.js"), "utf8");
const JS = "/assets/js/flows-market-floor.js";
const SHOTS = process.env.FLOOR_SHOTS || null;

const FUNDS = ["SPY", "QQQ", "IWM", "DIA"];
const ETFS = new Map([["XLK", "Tech"], ["XLC", "Comms"], ["XLY", "Cyclicals"], ["XLF", "Financials"], ["XLV", "Health care"], ["XLI", "Industrials"], ["XLP", "Staples"], ["XLE", "Energy"], ["XLB", "Materials"], ["XLU", "Utilities"], ["XLRE", "Real estate"]]);
const OTHERS = new Map([["TLT", "Bonds"], ["HYG", "Bonds"], ["GLD", "Commodities"], ["SLV", "Commodities"], ["VXX", "Volatility"], ["IBIT", "Crypto"], ["EEM", "International"]]);
const INDEX_LIST = L.FLOOR_FUNDS.other["Index options"];
const ROOT_OF = new Map(INDEX_LIST.map((t) => [t, L.ROOT_ALIAS[t] || t]));
const INDEX_ROOTS = INDEX_LIST.filter((t) => !L.ROOT_ALIAS[t]);
const SHORT = { "Technology": "Tech", "Consumer Cyclical": "Cyclicals", "Communication Services": "Comms", "Financial Services": "Financials", "Consumer Defensive": "Defensives", "Basic Materials": "Materials", "Real Estate": "Real estate", "Healthcare": "Health care" };
const GROUPS = ["funds", "index", "other", "stocks", "etf", "rest"];
const GROUP_LABEL = { funds: "Index funds", index: "Index options", etf: "Sector ETFs", other: "Other funds", stocks: "Stocks by sector", rest: "Not read" };
const FLOOR_FILL = 0.8;
const RESIDUAL_LABELS = new Set(["No sector", "Sector unread"]);
const residualRank = (t) => (RESIDUAL_LABELS.has(t.label) ? 1 : 0);
const PILLAR_W = 0.58, H_FLOOR = 0.06, HMAX = 2.1, HMAX_PHONE = 1.5, DENSE_H = 0.38, DENSE_LINES = 5, SEG_GAP = 0.6, PHONE_COLS = 6, OFFSETS = [0, 0.5, -0.5];
const leanRef = (net, prem, sided) => (sided > 0 ? { cat: net > 0 ? "up" : net < 0 ? "down" : "level", ratio: net / sided, cover: prem > 0 ? Math.min(1, sided / prem) : null } : null);
function linesOf(X, phone) {
  const of = (g) => X.tiles.filter((t) => t.group === g);
  const units = [];
  for (const g of X.groups) {
    const ts = of(g);
    if (!phone && g === "index" && of("funds").length) continue;
    if (!phone && g === "funds" && of("index").length) { units.push([{ tiles: ts.concat(of("index")), seg: ts.length, groups: ["funds", "index"], first: true }]); continue; }
    const cap = phone ? PHONE_COLS : Infinity, u = [];
    for (let i = 0; i < ts.length; i += cap) u.push({ tiles: ts.slice(i, i + cap), seg: null, groups: [g], first: i === 0 });
    units.push(u);
  }
  const hOf = premH(X);
  const tallest = (u) => Math.max(0, ...u.flatMap((l) => l.tiles.map(hOf)));
  return units.map((u, i) => ({ u, top: tallest(u), i })).sort((a, b) => b.top - a.top || a.i - b.i).flatMap((x) => x.u);
}
const headsRef = (X, phone) => linesOf(X, phone).filter((l) => l.first).flatMap((l) => l.groups);
const sideName = (t) => (t.group === "etf" && ETFS.has(t.label) ? t.label + " · " + ETFS.get(t.label) : t.label);
const baseX = (ln) => { const span = ln.tiles.length - 1 + (ln.seg === null ? 0 : SEG_GAP); return ln.tiles.map((t, c) => c + (ln.seg !== null && c >= ln.seg ? SEG_GAP : 0) - span / 2); };
const widthRef = (ln) => ln.tiles.length + (ln.seg === null ? 0 : SEG_GAP);
function hiddenRef(far, fo, near, no, hOf) {
  const xa = baseX(far).map((x) => x + fo), xb = baseX(near).map((x) => x + no);
  let s = 0;
  far.tiles.forEach((a, i) => near.tiles.forEach((b, j) => { s += (0.05 + hOf(a)) * hOf(b) * Math.max(0, 1 - Math.abs(xa[i] - xb[j]) / PILLAR_W); }));
  return s;
}
function premH(X) {
  const vs = X.tiles.map((t) => t.value.premium).filter((v) => v !== null && Math.abs(v) > 0).map(Math.abs);
  const p0 = vs.length ? Math.min(...vs) : 0, p1 = vs.length ? Math.max(...vs) : 0;
  return (t) => { const v = t.value.premium; if (v === null || !(Math.abs(v) > 0) || !(p1 > 0)) return 0; return p1 > p0 ? H_FLOOR + ((1 - H_FLOOR) * (Math.log(Math.abs(v)) - Math.log(p0))) / (Math.log(p1) - Math.log(p0)) : 1; };
}
function heightRef(v, vMin, vMax, hmax, scale) {
  if (v === null || !(vMax > 0) || !(Math.abs(v) > 0)) return 0;
  const a = Math.abs(v);
  if (scale === "linear") return (a / vMax) * hmax;
  if (!(vMax > vMin)) return hmax;
  return hmax * (H_FLOOR + ((1 - H_FLOOR) * (Math.log(a) - Math.log(vMin))) / (Math.log(vMax) - Math.log(vMin)));
}
const hmaxRef = (lines, W, phone) => (phone ? HMAX_PHONE : HMAX) * (lines >= DENSE_LINES ? (W >= 1400 || phone ? DENSE_H : DENSE_H * 0.7) : 1);
function scaleRef(X, measure) {
  const vals = X.tiles.map((t) => t.value[measure]).filter((v) => v !== null).map(Math.abs);
  const pos = vals.filter((v) => v > 0);
  return { vMax: vals.length ? Math.max(...vals) : 0, vMin: pos.length ? Math.min(...pos) : 0 };
}
function placement(SC, X, phone) {
  const bad = [];
  const lines = linesOf(X, phone);
  const byId = new Map(SC.tiles.map((s) => [s.id, s]));
  if (SC.lines !== lines.length) bad.push("the floor has " + SC.lines + " lines, the rule gives " + lines.length);
  const ox = lines.map((ln, ri) => {
    const bx = baseX(ln);
    let o = null;
    ln.tiles.forEach((t, c) => {
      const s = byId.get(t.id);
      if (!s) { bad.push(t.id + " is not drawn"); return; }
      if (s.row !== ri || s.col !== c) bad.push(t.id + " is on line " + s.row + " column " + s.col + ", the rule puts it on line " + ri + " column " + c);
      const d = s.x - bx[c];
      if (o === null) o = d; else if (Math.abs(d - o) > 1e-9) bad.push(t.id + " breaks its line's spacing");
    });
    return o === null ? 0 : o;
  });
  if (bad.length) return bad;
  for (const o of ox) if (!OFFSETS.some((k) => Math.abs(o - k) < 1e-9)) bad.push("a line is offset by " + o + ", neither half a pitch nor none");
  const w = lines.map(widthRef), pivot = w.indexOf(Math.max(...w));
  if (Math.abs(ox[pivot]) > 1e-9) bad.push("the widest line is offset by " + ox[pivot]);
  const hOf = premH(X);
  for (let i = 0; i < lines.length; i++) {
    if (i === pivot) continue;
    const j = i < pivot ? i + 1 : i - 1;
    const cost = (o) => (i < j ? hiddenRef(lines[i], o, lines[j], ox[j], hOf) : hiddenRef(lines[j], ox[j], lines[i], o, hOf));
    const best = Math.min(...OFFSETS.map(cost));
    if (cost(ox[i]) > best + 1e-9) bad.push("line " + i + " is offset by " + ox[i] + " though another offset hides less of the pillars behind (" + cost(ox[i]).toFixed(4) + " against " + best.toFixed(4) + ")");
    else if (Math.abs(ox[i]) > 1e-9 && cost(0) <= best + 1e-9) bad.push("line " + i + " is offset by " + ox[i] + " though no offset hides as little");
  }
  return bad;
}
const NAMES = [
  ["NVDA", "Technology", 1.0, 0.7], ["TSLA", "Consumer Cyclical", 0.92, 0.45], ["AAPL", "Technology", 0.5, 0.62], ["AMZN", "Consumer Cyclical", 0.46, 0.66],
  ["META", "Communication Services", 0.42, 0.7], ["MSFT", "Technology", 0.4, 0.58], ["AMD", "Technology", 0.36, 0.64], ["GOOGL", "Communication Services", 0.27, 0.6],
  ["COIN", "Financial Services", 0.2, 0.6], ["JPM", "Financial Services", 0.15, 0.4], ["XOM", "Energy", 0.14, 0.35], ["LLY", "Healthcare", 0.14, 0.5],
  ["BA", "Industrials", 0.11, 0.42], ["WMT", "Consumer Defensive", 0.06, 0.6], ["FCX", "Basic Materials", 0.05, 0.6], ["NEE", "Utilities", 0.04, 0.5],
  ["SPY", null, 3.2, 0.35], ["QQQ", null, 1.9, 0.42], ["IWM", null, 0.9, 0.3], ["DIA", null, 0.25, 0.5],
  ["XLK", null, 0.7, 0.6], ["XLF", null, 0.5, 0.4], ["XLE", null, 0.35, 0.3], ["XLV", null, 0.2, 0.55], ["XLY", null, 0.3, 0.62], ["XLP", null, 0.1, 0.5], ["XLI", null, 0.12, 0.5],
  ["TLT", null, 0.3, 0.25], ["HYG", null, 0.12, 0.4], ["GLD", null, 0.4, 0.7], ["SLV", null, 0.22, 0.75], ["VXX", null, 0.18, 0.8], ["IBIT", null, 0.3, 0.68], ["EEM", null, 0.1, 0.5],
];
const MEASURES = ["premium", "volume", "lean"];
const MLABEL = { premium: "Premium", volume: "Volume", lean: "Net lean" };

const stated = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const dollars = (r) => {
  const a0 = stated(r.askPrem) || 0, b0 = stated(r.bidPrem) || 0, k = a0 + b0 > r.prem ? r.prem / (a0 + b0) : 1, a = a0 * k, b = b0 * k;
  if (r.cp !== "C" && r.cp !== "P") return { up: 0, down: 0 };
  return r.cp === "C" ? { up: a, down: b } : { up: b, down: a };
};
function expected(alerts, universe) {
  const uniOk = Boolean(universe && universe.status === "ok");
  const sec = new Map();
  if (uniOk) universe.t.forEach((t, i) => sec.set(t, universe.sec[i] >= 0 ? universe.sectors[universe.sec[i]] : null));
  const tiles = new Map();
  const blank = (id, group, label) => ({ id, group, label, n: 0, prem: 0, up: 0, down: 0, vol: 0, volN: 0, names: new Map() });
  const add = (group, key, label, row) => {
    const id = group + ":" + key;
    if (!tiles.has(id)) tiles.set(id, blank(id, group, label));
    const t = tiles.get(id);
    t.n++; t.prem += row.prem;
    const s = dollars(row);
    t.up += s.up; t.down += s.down;
    if (typeof row.size === "number") { t.vol += row.size; t.volN++; }
    const nm = t.names.get(row.t) || { t: row.t, prem: 0 };
    nm.prem += row.prem;
    t.names.set(row.t, nm);
  };
  for (const t of FUNDS) tiles.set("funds:" + t, blank("funds:" + t, "funds", t));
  for (const [t] of ETFS) tiles.set("etf:" + t, blank("etf:" + t, "etf", t));
  let total = 0, count = 0;
  for (const r of alerts.rows) {
    if (!(r.prem > 0)) continue;
    total += r.prem; count++;
    if (FUNDS.includes(r.t)) add("funds", r.t, r.t, r);
    else if (ETFS.has(r.t)) add("etf", r.t, r.t, r);
    else if (ROOT_OF.has(r.t)) add("index", ROOT_OF.get(r.t), ROOT_OF.get(r.t), r);
    else if (OTHERS.has(r.t)) add("other", OTHERS.get(r.t), OTHERS.get(r.t), r);
    else {
      const s = !uniOk ? "Sector unread" : sec.get(r.t) || "No sector";
      add("stocks", s, SHORT[s] || s, r);
    }
  }
  const list = [...tiles.values()];
  const ETF_ORDER = [...ETFS.keys()];
  const ordered = [];
  for (const g of GROUPS) {
    const ts = list.filter((t) => t.group === g);
    if (g === "funds") ts.sort((a, b) => FUNDS.indexOf(a.label) - FUNDS.indexOf(b.label));
    else if (g === "etf") ts.sort((a, b) => ETF_ORDER.indexOf(a.label) - ETF_ORDER.indexOf(b.label));
    else if (g === "index") ts.sort((a, b) => INDEX_ROOTS.indexOf(a.label) - INDEX_ROOTS.indexOf(b.label));
    else ts.sort((a, b) => (g === "stocks" ? residualRank(a) - residualRank(b) : 0) || b.prem - a.prem || (a.label < b.label ? -1 : 1));
    ordered.push(...ts);
  }
  for (const t of ordered) {
    t.net = t.up - t.down;
    t.share = t.n ? t.prem / total : null;
    t.lean = t.n ? leanRef(t.net, t.prem, t.up + t.down) : null;
    t.why = t.n && !(t.up + t.down > 0) ? "none" : null;
    t.value = { premium: t.n ? t.prem : null, volume: t.volN ? t.vol : null, lean: t.n ? t.net : null };
    t.nameList = [...t.names.values()].sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1));
  }
  const groups = GROUPS.filter((g) => ordered.some((t) => t.group === g));
  return { tiles: ordered, groups, total, count, byId: new Map(ordered.map((t) => [t.id, t])) };
}
function camera({ cx, cy, scale, yaw, pitch, dist }) {
  const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (x, y, z) => {
    const X = x * cyw + z * syw;
    let Z = -x * syw + z * cyw;
    const Y = y * cp + Z * sp;
    Z = Z * cp - y * sp;
    const k = dist / (dist + Z);
    return { x: cx + X * k * scale, y: cy - Y * k * scale, k };
  };
}

const INSPECT = () => {
  const host = document.getElementById("mkFloor");
  const api = window.FlowsUI.floor && window.FlowsUI.floor.of(host);
  if (!api) return { none: true, text: host ? host.textContent : "" };
  const M = api.model(), SC = api.scene();
  const wrap = host.querySelector(".mk-fl");
  const canvas = host.querySelector("canvas");
  const cr = canvas.getBoundingClientRect();
  const mod = document.getElementById("mkFloorCard").getBoundingClientRect();
  const side = host.querySelector(".mk-fl-side");
  return {
    state: wrap.dataset.state, read: host.querySelector(".mk-fl-read").textContent, empty: host.querySelector(".mk-fl-empty").textContent, legend: host.querySelector(".mk-fl-leg").textContent,
    label: canvas.getAttribute("aria-label"), paints: api.paints(), reduced: api.reduced(), measure: api.measure_(),
    canvas: { w: cr.width, h: cr.height, left: cr.left, top: cr.top }, mod: { bottom: mod.bottom, right: mod.right },
    page: { sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth },
    model: M && { total: M.total, count: M.count, uniOk: M.uniOk, groups: M.groups.map((g) => ({ id: g.id, n: g.n, prem: g.prem, vol: g.vol, share: g.share })),
      tiles: M.tiles.map((t) => ({ id: t.id, group: t.group, label: t.label, n: t.n, prem: t.prem, vol: t.vol, volN: t.volN, net: t.net, share: t.share, lean: t.lean && t.lean.cat, ratio: t.lean ? t.lean.ratio : null, cover: t.lean ? t.lean.cover : null, why: t.leanWhy || null, top: t.top.map((x) => x.t), names: t.nameList.map((x) => [x.t, x.prem]) })) },
    scene: SC && { cam: SC.cam, view: SC.view, hmax: SC.hmax, vMax: SC.vMax, vMin: SC.vMin, scale: SC.scale, hFloor: SC.hFloor, sMax: SC.sMax, xr: SC.xr, zr: SC.zr, phone: SC.phone, lines: SC.lines, heads: SC.heads.map((x) => x.id), headRi: SC.heads.map((x) => x.ri),
      W: SC.W, H: SC.H, stretch: SC.stretch, margin: SC.margin, floor: SC.floor.map((q) => [q.x, q.y]),
      tiles: SC.tiles.map((s) => ({ id: s.id, row: s.row, col: s.col, x: s.x, z: s.z, v: s.v, h: s.h, lean: s.lean, stripe: s.stripe, px: s.px, py: s.py, bx: s.bx, by: s.by, pz: s.pz, box: s.box })) },
    labels: api.labels().labels, dropped: api.labels().dropped, cols: api.labels().cols,
    hits: [...host.querySelectorAll(".mk-fl-hit")].map((b) => ({ id: b.dataset.id, tab: b.tabIndex, w: b.getBoundingClientRect().width, hh: b.getBoundingClientRect().height, label: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed") })),
    side: side ? { hidden: side.hidden, head: (side.querySelector("h3") || {}).textContent || "", cols: [...side.querySelectorAll(".mk-fl-lh span")].map((s) => s.textContent), items: [...side.querySelectorAll(".mk-fl-list li")].map((li) => li.children[0].textContent), hrefs: [...side.querySelectorAll(".mk-fl-list a")].map((a) => a.getAttribute("href")), more: (side.querySelector(".mk-fl-sn") || {}).textContent || "", colTitle: (side.querySelector(".mk-fl-lh span:nth-child(3)") || {}).title || null, colCut: [...side.querySelectorAll(".mk-fl-lh span")].some((x) => x.scrollWidth > x.clientWidth + 1), vals: [...side.querySelectorAll(".mk-fl-list .mk-fl-v")].map((x) => x.textContent), valTitles: [...side.querySelectorAll(".mk-fl-list .mk-fl-v")].map((x) => x.title || null), valCut: [...side.querySelectorAll(".mk-fl-list .mk-fl-v")].some((x) => x.scrollWidth > x.clientWidth + 1) } : null,
    tables: [...host.querySelectorAll(".mk-fl-t")].map((t) => ({ caption: t.querySelector("caption").textContent, rows: [...t.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent)) })),
    seg: [...document.querySelectorAll("#mkFloorCard .ui-seg-i")].map((b) => [b.textContent, b.getAttribute("aria-selected")]),
  };
};
const PIXELS = (pts) => {
  const canvas = document.querySelector("#mkFloor canvas");
  const g = canvas.getContext("2d");
  const dpr = canvas.width / canvas.getBoundingClientRect().width;
  return pts.map(([x, y]) => [...g.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data]);
};
const FMT = (spec) => spec.map(([kind, v]) => (kind === "money" ? window.FlowsUI.F.money(v) : kind === "signed" ? window.FlowsUI.F.money(v, true) : window.FlowsUI.F.num(v)));

function verify(f, EXP, measure, { phone = false, orbit = false, scale = "log" } = {}) {
  const bad = [];
  const need = (c, m) => { if (!c) bad.push(m); };
  if (f.none) return ["the floor did not mount: " + f.text.slice(0, 80)];
  need(f.state === "ok", "state is " + f.state);
  const SC = f.scene, M = f.model;
  if (!SC || !M) return bad.concat(["no scene"]);
  need(f.measure === measure, "the measure is " + f.measure + " not " + measure);
  need(SC.phone === phone, "the floor's phone layout is " + SC.phone + " at this width");
  need(M.tiles.map((t) => t.id).join("|") === EXP.tiles.map((t) => t.id).join("|"), "tile order " + M.tiles.map((t) => t.id).join("|") + " is not " + EXP.tiles.map((t) => t.id).join("|"));
  need(Math.abs(M.total - EXP.total) < 1 && M.count === EXP.count, "total " + M.total + "/" + M.count + " against " + EXP.total + "/" + EXP.count);
  for (const t of M.tiles) {
    const e = EXP.byId.get(t.id);
    if (!e) { bad.push("tile " + t.id + " is not expected"); continue; }
    need(t.group === e.group && t.label === e.label && t.n === e.n && Math.abs(t.prem - e.prem) < 1e-6 && t.volN === e.volN && Math.abs(t.vol - e.vol) < 1e-6 && Math.abs(t.net - e.net) < 1e-6, "tile " + t.id + " sums " + [t.n, t.prem, t.vol, t.net] + " against " + [e.n, e.prem, e.vol, e.net]);
    need((t.share === null && e.share === null) || Math.abs(t.share - e.share) < 1e-9, "tile " + t.id + " share " + t.share + " against " + e.share);
    const el = e.lean;
    need((t.lean || null) === (el ? el.cat : null) && (!el || (Math.abs(t.ratio - el.ratio) < 1e-9 && Math.abs(t.cover - el.cover) < 1e-9)) && (t.why || null) === e.why,
      "tile " + t.id + " lean " + JSON.stringify([t.lean, t.ratio, t.cover, t.why]) + " against " + JSON.stringify([el && el.cat, el && el.ratio, el && el.cover, e.why]));
    need(t.names.map((x) => x[0]).join() === e.nameList.map((x) => x.t).join(), "tile " + t.id + " names are not ranked by premium");
    need(t.top.join() === e.nameList.slice(0, 3).map((x) => x.t).join(), "tile " + t.id + " top names");
  }
  for (const g of M.groups) {
    const es = EXP.tiles.filter((t) => t.group === g.id);
    need(Math.abs(g.prem - es.reduce((a, t) => a + t.prem, 0)) < 1e-6 && g.n === es.reduce((a, t) => a + t.n, 0), "group " + g.id + " sums");
    const hasVol = es.some((t) => t.volN);
    need((g.vol === null) === !hasVol && (g.vol === null || Math.abs(g.vol - es.reduce((a, t) => a + t.vol, 0)) < 1e-6), "group " + g.id + " volume");
  }
  need(M.groups.map((g) => g.id).join() === EXP.groups.join(), "group order " + M.groups.map((g) => g.id));
  const { vMax, vMin } = scaleRef(EXP, measure);
  const sMax = Math.max(0, ...EXP.tiles.map((t) => t.share || 0));
  const hmaxE = hmaxRef(linesOf(EXP, phone).length, SC.W, phone);
  need(Math.abs(SC.vMax - vMax) < 1e-6 && Math.abs(SC.vMin - vMin) < 1e-6, "scale " + SC.vMin + " to " + SC.vMax + " against " + vMin + " to " + vMax);
  need(SC.scale === scale && Math.abs(SC.hFloor - H_FLOOR) < 1e-12, "the floor draws the " + SC.scale + " scale with a floor of " + SC.hFloor + ", the rule is " + scale + " with " + H_FLOOR);
  need(Math.abs(SC.hmax - hmaxE) < 1e-9, "the tallest pillar may rise " + SC.hmax + ", the rule gives " + hmaxE);
  for (const x of placement(SC, EXP, phone)) bad.push(x);
  const cam = camera(SC.cam);
  let hBad = 0, nullBad = 0, projBad = 0, stripeBad = 0, leanBad = 0;
  for (const s of SC.tiles) {
    const e = EXP.byId.get(s.id);
    if (!e) continue;
    const v = e.value[measure];
    if (v === null) { if (s.v !== null || s.h !== 0) nullBad++; } else {
      if (s.v === null || Math.abs(s.v - v) > 1e-6) hBad++;
      if (Math.abs(s.h - heightRef(v, vMin, vMax, hmaxE, scale)) > 1e-9) hBad++;
    }
    const tp = cam(s.x, s.h, s.z), bp = cam(s.x, 0, s.z);
    if (Math.abs(tp.x - s.px) > 0.01 || Math.abs(tp.y - s.py) > 0.01 || Math.abs(bp.x - s.bx) > 0.01 || Math.abs(bp.y - s.by) > 0.01) projBad++;
    if (e.share === null ? s.stripe !== null : sMax === 0 || Math.abs(s.stripe - e.share / sMax) > 1e-9) stripeBad++;
    if ((s.lean || null) !== (e.lean ? e.lean.cat : null)) leanBad++;
  }
  need(!hBad, hBad + " pillars are not at their measure's height on the " + scale + " scale");
  need(!nullBad, nullBad + " tiles with no value are not a flat dash");
  need(!projBad, projBad + " pillars are not where the camera puts them");
  need(!stripeBad, stripeBad + " share stripes are wrong");
  need(!leanBad, leanBad + " tiles carry the wrong lean");
  need(SC.heads.join() === headsRef(EXP, phone).join(), "row headers " + SC.heads + ", the rule gives " + headsRef(EXP, phone));
  for (const s of SC.tiles) for (const u of SC.tiles) if (s.row < u.row && !(s.z > u.z)) { bad.push("an earlier row is not further back"); break; }
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  let over = 0, out = 0;
  f.labels.forEach((a, i) => { f.labels.forEach((b, j) => { if (j > i && hit(a.box, b.box)) over++; }); if (a.box[0] < 0 || a.box[1] < 0 || a.box[2] > f.canvas.w + 0.5 || a.box[3] > f.canvas.h + 0.5) out++; });
  need(!over, over + " label pairs overlap");
  need(!out, out + " labels leave the canvas");
  const PIL = 0.58;
  const pzOf = new Map(SC.tiles.map((s) => [s.id, s.pz]));
  const pillars = SC.tiles.filter((s) => s.v !== null && s.h > 0).map((s) => {
    const pts = [];
    for (const x of [s.x - PIL / 2, s.x + PIL / 2]) for (const y of [0, s.h]) for (const z of [s.z - PIL / 2, s.z + PIL / 2]) pts.push(cam(x, y, z));
    return { id: s.id, z: s.pz, box: [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))] };
  });
  const onPillar = f.labels.filter((l) => l.own && pillars.some((c) => c.id !== l.own && c.z < pzOf.get(l.own) && hit(c.box, l.box)));
  need(!onPillar.length, onPillar.length + " labels sit on a nearer pillar: " + onPillar.map((l) => l.text).join(", "));
  need(f.labels.filter((l) => SC.tiles.some((s) => s.label === l.text)).every((l) => l.own), "a tile label carries no owner, so its occlusion cannot be checked");
  if (!orbit) {
    const fx = SC.floor.map((q) => q[0]), fy = SC.floor.map((q) => q[1]);
    const innerW = SC.W - SC.margin.l - SC.margin.r, innerH = SC.H - SC.margin.t - SC.margin.b;
    const fillW = (Math.max(...fx) - Math.min(...fx)) / innerW, fillH = (Math.max(...fy) - Math.min(...fy)) / innerH;
    need(Math.min(...fx) >= SC.margin.l - 0.5 && Math.max(...fx) <= SC.W - SC.margin.r + 0.5 && Math.min(...fy) >= SC.margin.t - 0.5 && Math.max(...fy) <= SC.H - SC.margin.b + 0.5, "the floor leaves its stage");
    need(SC.stretch >= 1 && SC.stretch <= 1.9 + 1e-9, "the row stretch " + SC.stretch + " is outside 1 to 1.9");
    need(fillH >= FLOOR_FILL || fillW < 0.9 || SC.stretch >= 1.9 - 1e-6, "THE FLOOR LEAVES " + Math.round((1 - fillH) * 100) + "% OF ITS STAGE'S HEIGHT EMPTY while its rows could stand further apart (stretch " + SC.stretch.toFixed(2) + ", width filled " + Math.round(fillW * 100) + "%)");
    if (process.env.FLOOR_SHOW === "1") console.log("    floor fill " + f.canvas.w + "x" + f.canvas.h + " " + measure + ": width " + fillW.toFixed(3) + ", height " + fillH.toFixed(3) + ", stretch " + SC.stretch.toFixed(3));
  }
  if (!phone && !orbit) {
    for (const t of EXP.tiles) need(f.labels.some((x) => x.text === t.label), "tile " + t.label + " has no label");
    for (const t of EXP.tiles.filter((x) => x.group === "etf" && ETFS.has(x.label))) need(f.labels.some((x) => x.text === ETFS.get(t.label)), "the sector ETF " + t.label + " has no sector name (" + ETFS.get(t.label) + ") under it");
    for (const g of EXP.groups) need(f.labels.some((x) => x.text === GROUP_LABEL[g]), "row " + g + " has no header");
    need(f.labels.some((x) => /^[−$]?[\d.]+[KMB]?$|^\$/.test(x.text) && x.prio >= 8), "the tallest pillar has no value label");
  }
  need(f.hits.length === EXP.tiles.length && f.hits.filter((x) => x.tab === 0).length === 1, "hit targets " + f.hits.length + ", in tab order " + f.hits.filter((x) => x.tab === 0).length);
  const lead = EXP.tiles.filter((t) => t.group !== "rest" && t.value[measure] !== null).sort((a, b) => Math.abs(b.value[measure]) - Math.abs(a.value[measure]) || (a.id < b.id ? -1 : 1))[0];
  need(!lead || f.hits.find((x) => x.tab === 0).id === lead.id, "the one tab stop is not the largest class");
  need(!f.hits.some((x) => x.tab === 0 && x.id === "rest:market"), "the remainder holds the one tab stop");
  need(f.hits.every((x) => x.w >= 24 && x.hh >= 24 && x.label.includes(GROUP_LABEL[(x.id.split(":")[0])])), "a hit target is small or unlabelled");
  const best = EXP.groups.filter((g) => g !== "rest").map((g) => ({ g, p: EXP.tiles.filter((t) => t.group === g).reduce((a, t) => a + t.prem, 0) })).sort((a, b) => b.p - a.p)[0];
  if (f.side && !f.side.hidden && /^Classes by/.test(f.side.head)) {
    const rk = EXP.tiles.filter((t) => t.value[measure] !== null).sort((a, b) => (a.group === "rest") - (b.group === "rest") || Math.abs(b.value[measure]) - Math.abs(a.value[measure]) || (a.id < b.id ? -1 : 1)).concat(EXP.tiles.filter((t) => t.value[measure] === null)).map(sideName);
    need(f.side.items.join() === rk.slice(0, f.side.items.length).join() && f.side.items.length >= 3, "the side list is not ranked by the measure: " + f.side.items);
    need(JSON.stringify(f.side.cols) === JSON.stringify(["Class", { premium: "Premium", volume: "Volume", lean: "Net lean" }[measure], { premium: "Share", volume: "Prem. %", lean: "Prem. %" }[measure]]), "the side list header does not follow the switch: " + f.side.cols);
    need(f.side.colTitle === "Share of premium" && !f.side.colCut, "the third header's title or truncation: " + f.side.colTitle + " " + f.side.colCut);
  }
  const tail = measure === "volume" ? /contracts flagged\.$/ : measure === "lean" ? /net lean [^f]*$/ : /flagged\.$/;
  need(phone ? (!lead || (f.read.startsWith("Largest class: " + lead.label) && tail.test(f.read))) : f.read.startsWith("Most premium: " + GROUP_LABEL[best.g]), "the readout at rest does not lead with " + (phone ? "the " + measure + " pillar" : GROUP_LABEL[best.g]) + ": " + f.read);
  need(!phone || !/% of all/.test(f.read), "the phone line still carries the share of all: " + f.read);
  need(/by convention/.test(f.legend) && /Bullish/.test(f.legend) && /Bearish/.test(f.legend) && !/Mixed/.test(f.legend), "the legend does not state the convention, or still names a Mixed band: " + f.legend);
  need(!/\bat ask\b|\bat the ask\b|\bat bid\b|\bat the bid\b/i.test(f.legend + f.read + f.label), "feed wording");
  need(/squeezed to show small classes/.test(f.legend) === /Heights rank, not ratios/.test(f.legend) && !/the log of/.test(f.legend), "the legend does not give the reason for a squeezed scale beside 'heights rank, not ratios': " + f.legend);
  need(!/squeezed/.test(f.legend) || (/Height: .*?squeezed to show small classes\./.exec(f.legend) || [""])[0].split(/\s+/).length <= 14, "the legend's height sentence runs past 14 words, or is not one sentence: " + f.legend);
  need(f.page.sh <= f.page.ih + 1 && f.page.sw <= f.page.iw, "the page scrolls " + JSON.stringify(f.page));
  need(f.canvas.top + f.canvas.h <= f.mod.bottom + 1 && f.canvas.left + f.canvas.w <= f.mod.right + 1, "the canvas leaves its module");
  for (const s of SC.tiles) need(s.box[0] >= -1 && s.box[2] <= f.canvas.w + 1 && s.box[3] <= f.canvas.h + 1, "tile " + s.id + " leaves the canvas " + s.box.map(Math.round));
  return bad;
}

const headGaps = (f) => f.scene.heads.map((id, k) => {
  const first = Math.min(...f.scene.tiles.filter((s) => s.row === f.scene.headRi[k]).map((s) => s.box[0]));
  const ls = f.labels.filter((l) => l.tie === "row:" + id);
  return ls.length ? first - Math.max(...ls.map((l) => l.box[2])) : null;
});
const headsNear = (f) => {
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const g = headGaps(f).filter((x) => x !== null);
  const heads = f.labels.filter((l) => /^row:/.test(l.tie || ""));
  return {
    n: g.length,
    next: g.filter((x) => x >= 11 && x <= 13).length,
    inside: heads.every((l) => l.box[0] >= 0 && l.box[2] <= f.canvas.w + 0.5 && l.box[1] >= 0 && l.box[3] <= f.canvas.h + 0.5),
    clear: heads.every((l) => !f.cols.some((c) => hit(l.box, c.box))),
  };
};
const FOCUS_OF = () => { const a = document.activeElement; const k = a && ["mk-fl-pick", "mk-fl-x", "mk-fl-hit"].find((c) => a.classList.contains(c)); return k ? k + ":" + (a.dataset.id || "") : null; };
const HEAD_OF = () => (document.querySelector("#mkFloor .mk-fl-side h3") || {}).textContent || "";
async function focusRun(page) {
  const out = {};
  const take = () => page.evaluate((a) => window.FlowsUI.floor.of(document.getElementById("mkFloor")).take(a, { state: "ok" }), alerts);
  const id0 = await page.evaluate(() => document.querySelectorAll(".mk-fl-pick")[1].dataset.id);
  out.id0 = id0;
  await page.focus('.mk-fl-pick[data-id="' + id0 + '"]');
  await page.keyboard.press("Enter");
  out.opened = await page.evaluate(FOCUS_OF);
  out.openedHead = await page.evaluate(HEAD_OF);
  await take();
  out.heldOpen = await page.evaluate(FOCUS_OF);
  out.heldHead = await page.evaluate(HEAD_OF);
  await page.keyboard.press("Enter");
  out.back = await page.evaluate(FOCUS_OF);
  out.backHead = await page.evaluate(HEAD_OF);
  await take();
  out.heldPick = await page.evaluate(FOCUS_OF);
  out.heldPickHead = await page.evaluate(HEAD_OF);
  const hid = await page.evaluate(() => document.querySelector(".mk-fl-hit").dataset.id);
  await page.focus('.mk-fl-hit[data-id="' + hid + '"]');
  await take();
  out.hit = [hid, await page.evaluate(FOCUS_OF)];
  return out;
}
const browser = await launch();
const alerts = alertsFixture({ n: 320, seed: 5, names: NAMES, lean: { SPY: 0.1, QQQ: 0.92, NVDA: 0.9, TSLA: 0.12 } });
const plainAlerts = alertsFixture({ n: 320, seed: 5, names: NAMES });
const universe = universeFixture(NAMES);
const EXP = expected(alerts, universe);
const OFF = "SYA101";
const NAMES3 = NAMES.concat([[OFF, null, 3.5, 0.55]]);
const A3 = alertsFixture({ n: 360, seed: 11, names: NAMES3 });
const U3 = universeFixture(NAMES);
const E3 = expected(A3, U3);
const NAMES2 = NAMES.concat([["SPX", null, 7.5, 0.5], ["NDX", null, 1.2, 0.5]]);
const A2 = alertsFixture({ n: 360, seed: 9, names: NAMES2 });
const U2 = universeFixture(NAMES2);
const E2 = expected(A2, U2);
const NAMESP = [["SPY", null, 3.2, 0.35], ["QQQ", null, 1.9, 0.42], ["IWM", null, 0.9, 0.3], ["DIA", null, 0.6, 0.5],
  ...[...ETFS.keys()].map((t, i) => [t, null, 0.5 + (i % 4) * 0.15, 0.55]),
  ["SYP101", "Technology", 0.9, 0.6], ["SYP102", "Consumer Cyclical", 0.8, 0.5], ["SYP103", "Communication Services", 0.75, 0.6], ["SYP104", "Financial Services", 0.7, 0.45],
  ["SYP105", "Energy", 0.65, 0.4], ["SYP106", "Healthcare", 0.6, 0.5], ["SYP107", "Industrials", 0.55, 0.5], ["SYP108", "Consumer Defensive", 0.5, 0.55],
  ["SYP109", "Basic Materials", 0.5, 0.6], ["SYP110", "Utilities", 0.45, 0.5], ["SYP111", "Real Estate", 0.45, 0.45]];
const AP = alertsFixture({ n: 900, seed: 21, names: NAMESP, burst: false });
const UP = universeFixture(NAMESP);
const EP = expected(AP, UP);
{
  const html = PAGES.marketPage({ username: "u", owner: true, scenes: true });
  ok(/data-view="floor"/.test(html) && html.indexOf('id="mkP-floor"') < html.indexOf('id="mkP-session"') && html.indexOf('id="mkP-session"') < html.indexOf('id="mkP-tide"') && /data-defer="floor"/.test(html), "THE FLOOR IS THE MARKET PAGE'S FIRST AND DEFAULT VIEW, LOADED AS THE floor DEFER GROUP, WITH THE SESSION KEPT AS THE SECOND TAB");
  ok(/id="mkT-floor"[^>]*aria-selected="true"/.test(html) && /id="mkT-session"[^>]*aria-selected="false"/.test(html), "the Floor tab is the selected one");
  ok(/id="mkP-session"[^>]* inert/.test(html) && !/id="mkP-floor"[^>]* inert/.test(html), "the Session panel is inert and the Floor panel is not");
  ok(!/\/\/|\/\*/.test(SRC.replace(/"[^"\n]*"|'[^'\n]*'/g, "")), "no comment in the module");
  ok(!/#[0-9a-f]{3,8}\b|rgba?\(\s*\d/i.test(SRC.replace(/"#[0-9a-f]{3,6}"|'rgba?\(' ?|"rgba?\(" ?/gi, "").replace(/get\("--[a-z0-9-]+", "[^"]*"\)/g, "").replace(/rgba?\("[^"]*"/g, "")), "no colour literal outside token fallbacks");
  ok(EXP.count > 250 && EXP.groups.length === 4 && EXP.tiles.filter((t) => t.group === "etf" && !t.n).length >= 3, "the fixture: " + EXP.count + " windows, " + EXP.tiles.length + " classes, some ETFs with none flagged");
  console.log("  groups by hand: " + EXP.groups.map((g) => GROUP_LABEL[g] + " " + Math.round(EXP.tiles.filter((t) => t.group === g).reduce((a, t) => a + t.prem, 0) / 1e5) / 10 + "M").join(", "));
}
async function open(o = {}) {
  const r = await openMarket(browser, { alerts, universe, ...o });
  await r.page.waitForFunction(() => { const h = document.getElementById("mkFloor"); return h && window.FlowsUI.floor && window.FlowsUI.floor.of(h) && (window.FlowsUI.floor.of(h).scene() !== null || (h.querySelector(".mk-fl") && h.querySelector(".mk-fl").dataset.state !== "pending" && h.querySelector(".mk-fl").dataset.state !== "ok")); }, null, { timeout: 15000 }).catch(() => {});
  await r.page.evaluate(() => (document.fonts ? document.fonts.ready : null)).catch(() => {});
  await r.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))).catch(() => {});
  await r.page.waitForTimeout(300);
  return r;
}
const pick = async (page, m) => { await page.locator("#mkFloorCard .ui-seg-i", { hasText: MLABEL[m] }).click(); await page.waitForFunction((k) => window.FlowsUI.floor.of(document.getElementById("mkFloor")).measure_() === k, m, { timeout: 8000 }); await page.waitForTimeout(450); };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + ".png") }); } };
try {
  for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
    const { context, page, errors } = await open({ viewport: { width: w, height: h }, coarse: w < 500 });
    for (const m of MEASURES) {
      if (m !== "premium") await pick(page, m);
      const f = await page.evaluate(INSPECT);
      eq(verify(f, EXP, m, { phone: w < 640 }), [], `${w}x${h} ${m}: EVERY PILLAR IS AT ITS CLASS'S HEIGHT ON ONE SCALE, COLOURED BY LEAN, LABELS DO NOT OVERLAP, THE PAGE DOES NOT SCROLL`);
      await shot(page, `floor-${m}-${w}`);
      if (m === "premium") console.log(`  ${w}: ${f.scene.tiles.length} pillars on ${f.scene.lines} lines, ${f.labels.length} labels drawn, ${f.dropped.length} dropped, canvas ${Math.round(f.canvas.w)}x${Math.round(f.canvas.h)}, side ${f.side && !f.side.hidden}`);
    }
    await pick(page, "premium");
    const f0 = await page.evaluate(INSPECT);
    eq(f0.side.hidden, w < 800, `${w}: the side list shows only where the module is wide enough`);
    eq(errors, [], `${w}: no page error`);
    await context.close();
  }

  {
    const tickerPx = (f) => { const name = new Map(f.model.tiles.map((t) => [t.id, t.label])); return f.labels.filter((l) => l.own && name.get(l.own) === l.text).map((l) => l.box[3] - l.box[1] - 2); };
    const grown = (px) => px.length === EXP.tiles.length && px.filter((x) => x >= 14).length * 2 >= px.length;
    const wide = await open({ viewport: { width: 2560, height: 1440 } });
    const fw = await wide.page.evaluate(INSPECT);
    eq(verify(fw, EXP, "premium"), [], "2560x1440: every pillar keeps its label, none overlap, none sit on a nearer pillar");
    ok(grown(tickerPx(fw)), "2560x1440: at least half the tile tickers are drawn at 14 px or more");
    const nearW = headsNear(fw);
    ok(nearW.n >= 3 && nearW.next * 2 >= nearW.n, `2560x1440: AT LEAST HALF THE ROW HEADS STAND 11 TO 13 PX FROM THEIR ROW'S FIRST PILLAR (${nearW.next} of ${nearW.n}; gaps ${headGaps(fw).map((x) => x === null ? "none" : Math.round(x))})`);
    ok(nearW.inside && nearW.clear, "and every head stays inside the canvas and clear of every pillar");
    await wide.context.close();
    const desk = await open({ viewport: { width: 1440, height: 820 } });
    const fd = await desk.page.evaluate(INSPECT);
    ok(Math.max(...tickerPx(fd)) <= 11.01, "1440x820: the tile tickers stay at 11 px");
    const nearD = headsNear(fd);
    ok(nearD.next >= 1 && nearD.inside && nearD.clear, `1440x820: at least one head stands next to its row, none leaves the canvas or meets a pillar (${nearD.next} of ${nearD.n})`);
    await desk.context.close();
    const scaleLine = "const u = phone ? 1 : clamp(Math.floor(W / 70) / 20, 1, 1.45);";
    ok(SRC.includes(scaleLine), "the label scale anchors on the served module");
    const flat = await open({ viewport: { width: 2560, height: 1440 }, patch: { [JS]: [[scaleLine, "const u = 1;"]] } });
    ok(!grown(tickerPx(await flat.page.evaluate(INSPECT))), "THE PLANTED WRONG BUILD THAT KEEPS THE LABELS AT 11 PX AT 2560 FAILS THE LABEL SIZE CHECK");
    await flat.context.close();
    {
      const from = "near > 14 && ";
      ok(SRC.includes(from), "the head placement mutant anchors on the served module");
      const r = await open({ viewport: { width: 2560, height: 1440 }, patch: { [JS]: [[from, "false && "]] } });
      const x = headsNear(await r.page.evaluate(INSPECT));
      ok(!(x.n >= 3 && x.next * 2 >= x.n), "THE PLANTED WRONG BUILD THAT KEEPS EVERY ROW HEAD AT THE CANVAS EDGE FAILS THE HEAD DISTANCE CHECK");
      await r.context.close();
    }
    for (const [name, from, to, check] of [
      ["an opened class that snaps back on refresh", "sel = id && M.tiles.find((t) => t.id === id) || null;", "sel = null;", (r) => r.heldHead !== r.openedHead],
      ["focus lost on refresh", "const b = q && wrap.querySelector(q);\n      if (b) b.focus({ preventScroll: true });", "const b = q && wrap.querySelector(q);\n      void b;", (r) => r.heldPick !== "mk-fl-pick:" + r.id0 || r.hit[1] !== "mk-fl-hit:" + r.hit[0]],
      ["focus lost on a side button", "if (inSide) { const b = side.querySelector(", "if (false) { const b = side.querySelector(", (r) => r.opened !== "mk-fl-x:"],
      ["Back to classes focuses the first row", "prev ? '.mk-fl-pick[data-id=\"' + CSS.escape(prev.id) + '\"]' : \".mk-fl-pick\"", "\".mk-fl-pick\"", (r) => r.back !== "mk-fl-pick:" + r.id0],
    ]) {
      ok(SRC.includes(from), `planted build "${name}" anchors on the served module`);
      const r = await open({ patch: { [JS]: [[from, to]] } });
      const x = await focusRun(r.page);
      ok(check(x), `THE PLANTED WRONG BUILD "${name}" FAILS THE FOCUS CHECKS`);
      await r.context.close();
    }
    const flagged = await open({ viewport: { width: 2560, height: 1440 } });
    const SIDE = () => {
      const side = document.querySelector(".mk-fl-side");
      const lis = [...side.querySelectorAll(".mk-fl-list li")];
      const sn = side.querySelector(".mk-fl-sn");
      return { n: lis.length, names: lis.map((li) => li.children[0].textContent), vals: lis.map((li) => li.children[1].textContent), titles: lis.map((li) => li.children[1].getAttribute("title") || ""), more: sn ? sn.textContent : "" };
    };
    const fs = await flagged.page.evaluate(SIDE);
    const withVal = EXP.tiles.filter((t) => t.value.premium !== null).length;
    const none = EXP.tiles.filter((t) => t.value.premium === null);
    ok(none.length >= 3 && withVal >= 3, "the flagged world has ranked classes and classes with nothing flagged");
    ok(fs.n === EXP.tiles.length, `2560x1440 flagged basis: the side list holds every class, ${EXP.tiles.length}, and not only the ${withVal} that have a flagged window (${fs.n})`);
    eq(fs.names.slice(withVal), none.map(sideName), "the classes with nothing flagged follow the ranked ones, in the floor's order");
    ok(fs.vals.slice(0, withVal).every((v) => v !== "\u2014" && v !== "none flagged") && fs.vals.slice(withVal).every((v) => v === "none flagged"), "a ranked class prints its figure and a class with nothing flagged says so in words");
    ok(fs.titles.slice(0, withVal).every((t) => t === "") && fs.titles.slice(withVal).every((t) => t.length > 0), "an empty class carries its reason in the title, a ranked one none");
    eq(fs.more, EXP.tiles.length - fs.n > 0 ? "+" + (EXP.tiles.length - fs.n) + " more in the tables" : "", "the count is the classes not drawn");
    const fsvInspect = await flagged.page.evaluate(INSPECT);
    ok(!fsvInspect.side.valCut && !fsvInspect.side.colCut, "2560x1440: no figure or header of the side list is cut");
    await flagged.context.close();
    {
      const alertsNS = JSON.parse(JSON.stringify(alerts));
      for (const r of alertsNS.rows) if (r.t === "TLT" || r.t === "HYG") r.size = null;
      const EXPNS = expected(alertsNS, universe);
      const ns = await open({ viewport: { width: 2560, height: 1440 }, alerts: alertsNS });
      await pick(ns.page, "volume");
      const fsv = await ns.page.evaluate(SIDE);
      const volNull = EXPNS.tiles.filter((t) => t.value.volume === null);
      const withVolN = EXPNS.tiles.length - volNull.length;
      ok(volNull.some((t) => t.n > 0) && volNull.some((t) => !t.n), "the no-count world has a class with windows and no contract count and a class with nothing flagged");
      eq(fsv.vals.slice(withVolN), volNull.map((t) => (t.n ? "\u2014" : "none flagged")), "UNDER VOLUME a class with windows but no contract count keeps the dash, and a class with nothing flagged says none flagged");
      ok(fsv.titles.slice(withVolN).every((t) => t.length > 0), "and each carries its reason in the title");
      await ns.context.close();
    }
    const phoneSide = await open({ viewport: { width: 1440, height: 820 } });
    const ps = await phoneSide.page.evaluate(SIDE);
    {
      const dv = await phoneSide.page.evaluate(INSPECT);
      ok(!dv.side.valCut && !dv.side.colCut, "1440x820: no figure or header of the side list is cut, premium");
      for (const m of ["volume", "lean"]) {
        await pick(phoneSide.page, m);
        const dm = await phoneSide.page.evaluate(INSPECT);
        ok(!dm.side.colCut && !dm.side.valCut && dm.side.colTitle === "Share of premium" && dm.side.cols[2] === "Prem. %", "1440x820 " + m + ": the third header reads Prem. % with its title and is not cut: " + dm.side.cols);
      }
      await pick(phoneSide.page, "premium");
    }
    ok(ps.n > 0 && ps.n < EXP.tiles.length && ps.more === "+" + (EXP.tiles.length - ps.n) + " more in the tables", `1440x820: where rows run out the count is the classes not drawn (${ps.n} drawn, "${ps.more}")`);
    await phoneSide.context.close();
    for (const [name, from, to] of [
      ["empty classes dropped from the list", "const rows = rank.concat(M.tiles.filter((t) => !isNum(valueOf(t, measure))));", "const rows = rank;"],
      ["the count from every class", "const left = rows.length - Math.min(rowsR, rows.length);", "const left = M.tiles.length - Math.min(rowsR, rank.length);"],
      ["no reason on an empty class", "title: isNum(v) ? null : whyNull(t, measure)", "title: null"],
      ["a class with nothing flagged printed as a bare dash", '!isNum(v) ? (t.n ? DASH : "none flagged") : measure', "!isNum(v) ? DASH : measure"],
    ]) {
      ok(SRC.includes(from), `planted build "${name}" anchors on the served module`);
      const r = await open({ viewport: { width: 2560, height: 1440 }, patch: { [JS]: [[from, to]] } });
      const x = await r.page.evaluate(SIDE);
      const caught = x.n !== EXP.tiles.length || x.more !== "" || x.titles.slice(withVal).some((t) => t.length === 0) || x.vals.slice(withVal).some((v) => v !== "none flagged");
      ok(caught, `THE PLANTED WRONG BUILD "${name}" FAILS THE FLAGGED SIDE LIST CHECK`);
      await r.context.close();
    }
    for (const [name, from, to] of [
      ["the third header stays Share under every measure", 'measure === "premium" ? "Share" : "Prem. %"', '"Share"'],
      ["the third header loses its title", '{ title: "Share of premium" }', "{}"],
    ]) {
      ok(SRC.includes(from), `planted build "${name}" anchors on the served module`);
      const r = await open({ patch: { [JS]: [[from, to]] } });
      await pick(r.page, "volume");
      const bad = verify(await r.page.evaluate(INSPECT), EXP, "volume");
      ok(bad.length > 0, `THE PLANTED WRONG BUILD "${name}" FAILS THE SIDE HEADER CHECK`);
      await r.context.close();
    }
  }

  {
    const { context, page } = await open({});
    const f = await page.evaluate(INSPECT);
    const rank = EXP.tiles.filter((t) => t.value.premium !== null).sort((a, b) => b.value.premium - a.value.premium || (a.id < b.id ? -1 : 1));
    eq(f.side.items.slice(0, 5), rank.slice(0, 5).map(sideName), "THE SIDE LIST RANKS THE CLASSES BY THE CHOSEN MEASURE");
    eq(f.seg, [["Premium", "true"], ["Volume", "false"], ["Net lean", "false"]], "the height switch starts on Premium");
    await pick(page, "volume");
    const fv = await page.evaluate(INSPECT);
    const rankV = EXP.tiles.filter((t) => t.value.volume !== null).sort((a, b) => b.value.volume - a.value.volume || (a.id < b.id ? -1 : 1));
    eq(fv.side.items.slice(0, 5), rankV.slice(0, 5).map(sideName), "the side list follows the Volume measure");
    await pick(page, "lean");
    const fl = await page.evaluate(INSPECT);
    const rankL = EXP.tiles.filter((t) => t.value.lean !== null).sort((a, b) => Math.abs(b.value.lean) - Math.abs(a.value.lean) || (a.id < b.id ? -1 : 1));
    eq(fl.side.items.slice(0, 5), rankL.slice(0, 5).map(sideName), "and Net lean");
    await pick(page, "premium");

    const lead = rank[0];
    await page.focus('.mk-fl-hit[tabindex="0"]');
    await page.waitForFunction(() => document.documentElement.dataset.focusKeep === "on");
    eq(await page.evaluate(() => document.activeElement.dataset.id), lead.id, "THE ONE HIT IN THE TAB ORDER IS THE TALLEST PILLAR");
    ok((await page.evaluate(() => document.querySelector(".mk-fl-read").textContent)).startsWith(lead.label), "and the readout names it");
    const order = EXP.tiles.map((t) => t.id);
    const at = order.indexOf(lead.id);
    await page.keyboard.press("ArrowRight");
    eq(await page.evaluate(() => document.activeElement.dataset.id), order[at + 1], "ArrowRight moves to the next class");
    await page.keyboard.press("End");
    eq(await page.evaluate(() => document.activeElement.dataset.id), order[order.length - 1], "End reaches the last class");
    await page.keyboard.press("Home");
    eq(await page.evaluate(() => document.activeElement.dataset.id), order[0], "Home returns to the first");
    await page.keyboard.press("Enter");
    let g = await page.evaluate(INSPECT);
    eq(g.hits.filter((x) => x.pressed === "true").map((x) => x.id), [order[0]], "Enter selects the class");
    ok(g.read.startsWith(EXP.byId.get(order[0]).label) && /top names/.test(g.read), "and the readout gives its lines: " + g.read);
    await page.keyboard.press("Escape");
    await page.waitForFunction((id) => document.activeElement && document.activeElement.dataset.id === id, order[0], { timeout: 5000 });
    g = await page.evaluate(INSPECT);
    ok(g.hits.every((x) => x.pressed === "false"), "Escape clears the selection");
    eq(await page.evaluate(() => document.activeElement.dataset.id), order[0], "and the keyboard stays on the same pillar");
    await page.evaluate(() => document.activeElement.blur());
    g = await page.evaluate(INSPECT);
    ok(g.read.startsWith("Most premium"), "and the readout at rest is the market's, with nothing selected: " + g.read);
    const stock = EXP.tiles.filter((t) => t.group === "stocks").sort((a, b) => b.prem - a.prem)[0];
    await page.focus(`.mk-fl-hit[data-id="${stock.id}"]`);
    await page.keyboard.press("Enter");
    g = await page.evaluate(INSPECT);
    eq(g.side.head, stock.label, "SELECTING A CLASS DRILLS THE SIDE LIST TO ITS NAMES");
    eq(g.side.items.slice(0, 8), stock.nameList.slice(0, 8).map((x) => x.t), "the names are ranked by flagged premium");
    ok(g.side.hrefs.every((u) => /^\/flows\/ticker\/\?t=[A-Z]+$/.test(u)), "each name links to its ticker page");
    await page.locator(".mk-fl-x").click();
    g = await page.evaluate(INSPECT);
    ok(/Classes by/.test(g.side.head), "Back to classes returns to the ranking");
    {
      const r = await focusRun(page);
      ok(r.opened === "mk-fl-x:" && r.openedHead !== "" && !/Classes by/.test(r.openedHead), `ENTER ON A CLASS ROW LEAVES FOCUS ON THE NEW BACK TO CLASSES BUTTON, NOT ON THE BODY (${r.opened})`);
      eq(r.back, "mk-fl-pick:" + r.id0, "and Enter on Back to classes puts focus on the class row it came from");
      ok(/Classes by/.test(r.backHead), "with the ranking showing");
      eq([r.heldOpen, r.heldHead], [r.opened, r.openedHead], "A REFRESH OF THE FLAGGED WINDOWS KEEPS THE OPENED CLASS AND FOCUS ON ITS BACK BUTTON");
      eq([r.heldPick, /Classes by/.test(r.heldPickHead)], ["mk-fl-pick:" + r.id0, true], "a refresh keeps focus on the same class row and the ranking");
      eq(r.hit, [r.hit[0], "mk-fl-hit:" + r.hit[0]], "and on the same pillar");
    }
    await page.locator('.mk-fl-hit[data-id="funds:SPY"]').click({ force: true });
    g = await page.evaluate(INSPECT);
    ok(g.hits.some((x) => x.pressed === "true") && g.side.head !== "" && !/Classes by/.test(g.side.head), "a click selects a pillar and drills");
    await shot(page, "floor-selected-1440");
    await page.keyboard.press("Escape");

    const v0 = (await page.evaluate(INSPECT)).scene.view;
    await page.mouse.move(700, 560);
    await page.mouse.down();
    await page.mouse.move(760, 540, { steps: 6 });
    await page.mouse.up();
    await page.mouse.move(5, 5);
    const v1 = (await page.evaluate(INSPECT));
    ok(v1.scene.view.yaw > v0.yaw + 0.05 && v1.scene.view.pitch < v0.pitch - 0.01, "A DRAG ORBITS THE CAMERA: yaw " + v0.yaw.toFixed(3) + " to " + v1.scene.view.yaw.toFixed(3));
    eq(verify(v1, EXP, "premium", { orbit: true }), [], "after an orbit every pillar is still where the camera puts it with no label overlap");
    eq(v1.hits.filter((x) => x.pressed === "true").length, 0, "a drag does not select a pillar");
    await page.focus('.mk-fl-hit[tabindex="0"]');
    await page.keyboard.press("Shift+ArrowLeft");
    const v2 = (await page.evaluate(INSPECT)).scene.view;
    ok(v2.yaw < v1.scene.view.yaw - 0.03, "Shift and an arrow orbit from the keyboard");
    await page.locator(".mk-fl-rc").click();
    const v3 = (await page.evaluate(INSPECT)).scene.view;
    ok(Math.abs(v3.yaw - v0.yaw) < 1e-9 && Math.abs(v3.pitch - v0.pitch) < 1e-9, "Recentre returns to the opening view");
    for (let i = 0; i < 60; i++) await page.evaluate(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).orbit(10, 10));
    const vc = (await page.evaluate(INSPECT)).scene.view;
    ok(vc.yaw <= 40.0001 * Math.PI / 180 && vc.pitch <= 62.0001 * Math.PI / 180, "the orbit is clamped");
    await page.locator(".mk-fl-rc").click();

    await page.click('.mk-fl-tb[aria-haspopup="dialog"]');
    const dlg = await page.evaluate(() => { const d = document.querySelector(".mk-fl-dlg"); return { open: d.open, tables: d.querySelectorAll(".mk-fl-t").length, fits: d.getBoundingClientRect().height <= innerHeight + 1 }; });
    eq(dlg, { open: true, tables: 2, fits: true }, "THE TABLES BUTTON OPENS THE TWIN IN A DIALOG THAT FITS THE SCREEN");
    const tb = await page.evaluate(INSPECT);
    const ranked = EXP.tiles.slice().sort((a, b) => b.prem - a.prem || (a.id < b.id ? -1 : 1));
    eq(tb.tables[0].rows.map((r) => r[0]), ranked.map(sideName), "the class table lists every class by flagged premium");
    const fmt = await page.evaluate(FMT, ranked.flatMap((t) => [["money", t.prem]]));
    ok(ranked.every((t, i) => (t.n ? tb.tables[0].rows[i][2] === fmt[i] : tb.tables[0].rows[i][2] === "—")), "each premium cell is the formatted sum, a dash where nothing was flagged");
    eq(tb.tables[1].rows.map((r) => r[0]), EXP.tiles.flatMap((t) => t.nameList).sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1)).slice(0, 40).map((x) => x.t), "the names table holds the largest names by flagged premium");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    eq(await page.evaluate(() => ({ open: document.querySelector(".mk-fl-dlg").open, hidden: document.querySelector(".mk-fl-tables").hidden })), { open: false, hidden: true }, "and Escape closes it");

    const scaleNow = () => page.evaluate(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).scene().scale);
    await page.click(".mk-fl-sc");
    await page.waitForFunction(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).scene().scale === "linear", null, { timeout: 8000 });
    await page.waitForTimeout(250);
    const fLin = await page.evaluate(INSPECT);
    eq(verify(fLin, EXP, "premium", { scale: "linear" }), [], "THE LINEAR SCALE: ONE CLICK DRAWS EVERY PILLAR IN PROPORTION TO ITS PREMIUM");
    ok(/scale=linear/.test(await page.evaluate(() => location.hash)) && /in proportion/.test(fLin.legend) && !/squeezed/.test(fLin.legend) && /Use a log scale/.test(fLin.legend), "and the address and the legend say so: " + fLin.legend);
    await page.click(".mk-fl-sc");
    await page.waitForFunction(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).scene().scale === "log", null, { timeout: 8000 });
    await page.waitForTimeout(250);
    eq(verify(await page.evaluate(INSPECT), EXP, "premium"), [], "and a second click returns to the log scale, from the smallest pillar to the largest: " + (await scaleNow()));

    const before = await page.evaluate(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).paints());
    await page.waitForTimeout(2000);
    eq(await page.evaluate(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).paints()), before, "PAINT CENSUS AT REST IS ZERO over two seconds");

    const f2 = await page.evaluate(INSPECT);
    const pts = [];
    const want = [];
    const nearer = (s) => f2.scene.tiles.filter((u) => u.pz < s.pz);
    for (const s of f2.scene.tiles) {
      const e = EXP.byId.get(s.id);
      if (!e || s.v === null || s.h < 0.9 || !e.lean || e.lean.cat === "level" || Math.abs(e.lean.ratio) < 0.15) continue;
      const pt = [s.bx - 4, (s.by + s.py) / 2];
      if (nearer(s).some((u) => pt[0] >= u.box[0] && pt[0] <= u.box[2] && pt[1] >= u.box[1] && pt[1] <= u.box[3])) continue;
      pts.push(pt); want.push(e.lean.cat);
    }
    const px = await page.evaluate(PIXELS, pts);
    ok(px.length >= 2 && px.every((c, i) => (want[i] === "up" ? c[1] > c[0] + 8 : c[0] > c[1] + 8)), "A TALL BULLISH PILLAR IS GREEN AND A BEARISH ONE RED ON THE CANVAS: " + JSON.stringify(px.map((c, i) => [want[i], c.slice(0, 3)])));
    const dash = f2.scene.tiles.filter((s) => s.v === null && !f2.scene.tiles.some((u) => u.pz < s.pz && s.bx >= u.box[0] && s.bx <= u.box[2] && s.by >= u.box[1] && s.by <= u.box[3]));
    const dpx = await page.evaluate(PIXELS, dash.map((s) => [s.bx, s.by]));
    ok(dpx.length >= 1 && dpx.every((c) => Math.abs(c[0] - c[1]) < 22 && Math.abs(c[2] - c[1]) < 40), "a class with nothing flagged is a neutral dashed tile, never a colour: " + JSON.stringify(dpx.map((c) => c.slice(0, 3))));
    const cpu = await page.evaluate(() => {
      const api = window.FlowsUI.floor.of(document.getElementById("mkFloor"));
      const cv = document.createElement("canvas"); cv.width = 1200; cv.height = 500; const g = cv.getContext("2d");
      const ref = () => { const t0 = performance.now(); for (let r = 0; r < 20; r++) { for (let i = 0; i < 160; i++) { g.beginPath(); g.arc(20 + (i * 37) % 1160, 20 + (i * 53) % 460, 12, 0, 6.283); g.fillStyle = "rgb(" + (i % 255) + ",120,90)"; g.fill(); } for (let i = 0; i < 60; i++) { g.font = "11px sans-serif"; g.fillText("label " + i, (i * 97) % 1100, 20 + (i * 13) % 460); } } return (performance.now() - t0) / 20; };
      const s = [], rr = [];
      for (let k = 0; k < 4; k++) { s.push(api.measure(30)); rr.push(ref()); }
      const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
      return { subject: med(s), ref: med(rr) };
    });
    console.log(`  frame cost: ${cpu.subject.toFixed(2)} ms a paint (reference canvas workload ${cpu.ref.toFixed(2)} ms, ratio ${(cpu.subject / cpu.ref).toFixed(2)})`);
    ok(cpu.subject <= Math.max(6, cpu.ref * 2), "A PAINT COSTS AT MOST TWICE THE REFERENCE CANVAS WORKLOAD (floor 6 ms; target under 2 ms): " + cpu.subject.toFixed(2) + " against " + cpu.ref.toFixed(2));
    await context.close();
  }

  {
    const { context, page } = await open({ reduced: true });
    const f = await page.evaluate(INSPECT);
    ok(f.reduced, "the page reads reduced motion");
    eq(verify(f, EXP, "premium"), [], "UNDER REDUCED MOTION THE SAME STILL FRAME IS DRAWN");
    await context.close();
  }

  {
    const part = JSON.parse(JSON.stringify(alerts));
    part.rows = part.rows.map((r) => (r.t === "GLD" || r.t === "TLT" || r.t === "HYG" ? { ...r, size: null } : r));
    const E = expected(part, universe);
    const { context, page } = await open({ alerts: part });
    await pick(page, "volume");
    const f = await page.evaluate(INSPECT);
    eq(verify(f, E, "volume"), [], "A CLASS WITH NO CONTRACT COUNT IS A DASH ON THE VOLUME VIEW, A CLASS WITH SOME IS SUMMED FROM THOSE");
    const com = E.byId.get("other:Commodities"), bonds = E.byId.get("other:Bonds");
    ok(com.volN > 0 && com.volN < com.n && bonds.n > 0 && bonds.volN === 0, "the fixture has a partly counted class and an uncounted one");
    ok(f.scene.tiles.find((s) => s.id === "other:Commodities").v !== null, "the partly counted class still has a height");
    ok(/from \d+ of \d+ windows/.test(f.hits.find((x) => x.id === "other:Commodities").label), "and says how many windows the volume comes from");
    ok(f.scene.tiles.find((s) => s.id === "other:Bonds").v === null && /no contract count carried/.test(f.hits.find((x) => x.id === "other:Bonds").label), "Bonds: value null, reason spoken");
    ok(/no flagged window/.test(f.hits.find((x) => x.id === "etf:XLU").label), "an ETF with nothing flagged says so");
    await shot(page, "floor-volume-partial-1440");
    await context.close();
  }

  {
    const { context, page } = await open({ universe: { status: "pending" } });
    const f = await page.evaluate(INSPECT);
    const E = expected(alerts, { status: "pending" });
    eq(verify(f, E, "premium"), [], "WITHOUT THE UNIVERSE EVERY STOCK IS IN ONE Sector unread TILE AND THE FUNDS ARE STILL THEIR OWN CLASSES");
    ok(f.model.tiles.some((t) => t.id === "stocks:Sector unread") && f.model.tiles.filter((t) => t.group === "stocks").length === 1, "one unread stocks tile");
    await context.close();
  }
  {
    const { context, page } = await open({ alertsStatus: 500 });
    const f = await page.evaluate(INSPECT);
    ok(f.state === "unavailable" && /^Unavailable: /.test(f.empty) && /HTTP 500/.test(f.empty), "A FAILED FEED IS AN UNAVAILABLE STATE WITH ITS REASON: " + f.empty);
    await shot(page, "floor-unavailable-1440");
    await context.close();
  }
  {
    const { context, page } = await open({ alerts: { v: 1, status: "pending" } });
    const f = await page.evaluate(INSPECT);
    ok(f.state === "pending" && /^Pending: /.test(f.empty), "a pending feed says so: " + f.empty);
    await shot(page, "floor-pending-1440");
    await context.close();
  }
  {
    const { context, page } = await open({ alerts: { ...alerts, rows: [] } });
    const f = await page.evaluate(INSPECT);
    ok(f.state === "quiet" && /No flagged window/.test(f.empty) && /not a forecast/.test(f.empty), "an empty feed is a quiet reading, not a forecast: " + f.empty);
    await shot(page, "floor-empty-1440");
    await context.close();
  }
  {
    const { context, page } = await open({ viewport: { width: 390, height: 844 }, coarse: true });
    const f = await page.evaluate(INSPECT);
    ok(f.scene.lines > f.scene.heads.length, "ON A PHONE THE LONG ROWS WRAP INTO SHORTER LINES: " + f.scene.lines + " lines for " + f.scene.heads.length + " groups");
    ok(f.hits.every((x) => x.w >= 43.9 && x.hh >= 43.9), "every hit target is at least 44 px on a coarse pointer");
    await page.locator('.mk-fl-hit[data-id="funds:SPY"]').click({ force: true });
    const g = await page.evaluate(INSPECT);
    ok(g.hits.some((x) => x.pressed === "true") && /SPY/.test(g.read), "a tap selects a pillar and the readout names it: " + g.read);
    await shot(page, "floor-selected-390");
    await page.focus('.mk-fl-hit[data-id="funds:SPY"]');
    await page.keyboard.press("Escape");
    await page.mouse.move(2, 2);
    await page.waitForFunction(() => /^Largest class: /.test(document.querySelector(".mk-fl-read").textContent));
    const g1 = await page.evaluate(INSPECT);
    ok(g1.hits.every((x) => x.pressed === "false") && /^Largest class: /.test(g1.read) && /flagged\.$/.test(g1.read), "on a phone Escape returns the readout to the leading pillar of the measure: " + g1.read);
    await pick(page, "lean");
    const g3 = await page.evaluate(INSPECT);
    ok(/^Largest class: .*net lean /.test(g3.read) && g3.read !== g1.read, "and the phone line follows the measure switch: " + g3.read);
    await context.close();
    const anchor = "return own ? tileOf(own.id) : b ? b.__t : null;";
    ok(SRC.includes(anchor), 'mutant "tap-by-button" anchors on the served module');
    const r = await open({ viewport: { width: 390, height: 844 }, coarse: true, patch: { [JS]: [[anchor, "return b ? b.__t : null;"]] } });
    await r.page.locator('.mk-fl-hit[data-id="funds:SPY"]').click({ force: true });
    const g2 = await r.page.evaluate(INSPECT);
    const caught = /^SPY/.test(g2.read) ? null : "a tap on SPY's own pillar selected " + g2.read.slice(0, 40);
    console.log("  planted tap-by-button: " + (caught || "NOT CAUGHT"));
    ok(caught !== null, 'THE PLANTED WRONG BUILD "tap-by-button: a tap picks whichever enlarged target is on top" FAILS');
    await r.context.close();
  }

  {
    const spx = E2.byId.get("index:SPX"), ndx = E2.byId.get("index:NDX");
    ok(spx && ndx && spx.prem === Math.max(...E2.tiles.map((t) => t.prem)) && !E2.byId.has("other:Index options") && E2.groups.join() === "funds,index,other,stocks,etf", "THE INDEX OPTIONS WORLD: each index option root is its own pillar in the Index options group, SPX the largest, and no Other funds class holds them");
    for (const [w, h] of [[1920, 1080], [1440, 820]]) {
      const { context, page, errors } = await open({ viewport: { width: w, height: h }, alerts: A2, universe: U2 });
      const f = await page.evaluate(INSPECT);
      eq(verify(f, E2, "premium"), [], `${w}x${h} WITH A TALL SPX PILLAR BESIDE THE INDEX FUNDS IN ONE BACK LINE NO LABEL IS DRAWN ON A NEARER PILLAR, NONE OVERLAP, AND EVERY CLASS KEEPS ITS LABEL`);
      ok(f.scene.tiles.filter((x) => x.id.startsWith("funds:") || x.id.startsWith("index:")).every((x) => x.row === 0), `${w}: the index funds and the index option roots share the back line`);
      console.log(`  index options world ${w}: ${f.labels.length} labels drawn, dropped ${f.dropped.join(", ") || "none"}`);
      await shot(page, `floor-index-options-${w}`);
      eq(errors, [], `${w}: no page error in the index options world`);
      await context.close();
    }
    const from = "const behind = (cols, own, z, box) => cols.some(";
    ok(SRC.includes(from), "the occlusion mutant anchors on the served module");
    const r = await open({ viewport: { width: 1440, height: 820 }, alerts: A2, universe: U2, patch: { [JS]: [[from, "const behind = (cols, own, z, box) => false && cols.some("]] } });
    const why = verify(await r.page.evaluate(INSPECT), E2, "premium").find((x) => /nearer pillar/.test(x)) || null;
    console.log("  planted labels drawn over nearer pillars: " + (why || "NOT CAUGHT").slice(0, 120));
    ok(why !== null, "THE PLANTED WRONG BUILD THAT DRAWS LABELS OVER NEARER PILLARS FAILS THE OCCLUSION CHECK");
    await r.context.close();
  }

  {
    const stocks3 = E3.tiles.filter((t) => t.group === "stocks");
    const none3 = E3.byId.get("stocks:No sector");
    const offSum = A3.rows.filter((r) => r.t === OFF && r.prem > 0).reduce((a, r) => a + r.prem, 0);
    ok(none3 && stocks3.length > 1 && stocks3.filter((t) => t !== none3).every((t) => none3.prem > t.prem), "THE NO SECTOR WORLD: the off-universe name puts No sector above every named sector by premium");
    ok(stocks3[stocks3.length - 1] === none3 && Math.abs(none3.prem - offSum) < 1e-6 && offSum > 0, "in the test's own model the No sector tile is last among the stocks and holds exactly the off-universe premium");
    const { context, page, errors } = await open({ viewport: { width: 1440, height: 820 }, alerts: A3, universe: U3 });
    const f = await page.evaluate(INSPECT);
    eq(verify(f, E3, "premium"), [], "1440x820 WITH AN OFF-UNIVERSE NAME THE RESIDUAL No sector PILLAR SITS LAST IN THE STOCKS ROW WHATEVER ITS PREMIUM");
    const got = f.model.tiles.filter((t) => t.group === "stocks");
    eq(got[got.length - 1].id, "stocks:No sector", "the served model puts No sector after every named sector");
    ok(Math.abs(got[got.length - 1].prem - offSum) < 1e-6, "and its premium equals the off-universe sum computed from the rows: " + got[got.length - 1].prem + " against " + offSum);
    ok(got.slice(0, -1).every((t, i, a) => i === 0 || a[i - 1].prem > t.prem || (a[i - 1].prem === t.prem && a[i - 1].label < t.label)), "the named sectors keep their premium order");
    eq(errors, [], "1440: no page error in the No sector world");
    await shot(page, "floor-no-sector-1440");
    await context.close();
  }

  {
    const { context, page, errors } = await open({ viewport: { width: 1440, height: 820 }, alerts: AP, universe: UP });
    const f = await page.evaluate(INSPECT);
    ok(EP.tiles.filter((t) => t.group === "stocks").length === 11 && EP.groups.join() === "funds,stocks,etf", "THE PARITY WORLD: eleven sector lines of stocks behind the eleven sector ETFs");
    eq(verify(f, EP, "premium"), [], "1440x820 IN THE PARITY WORLD EVERY LINE SITS WHERE THE STAGGER RULE PUTS IT");
    const mean = (g) => { const xs = f.scene.tiles.filter((x) => x.id.startsWith(g + ":")).map((x) => x.x); return xs.reduce((a, v) => a + v, 0) / xs.length; };
    ok(Math.abs(Math.abs(mean("etf") - mean("stocks")) - 0.5) < 1e-9, "A LINE AS WIDE AS THE LINE BEHIND IT SITS HALF A PITCH OVER, SO ITS PILLARS STAND BETWEEN THOSE BEHIND: " + (mean("etf") - mean("stocks")));
    eq(errors, [], "no page error in the parity world");
    await shot(page, "floor-parity-1440");
    await context.close();
  }

  const HEIGHT_LINE = "return hmax * (H_FLOOR + ((1 - H_FLOOR) * (Math.log(a) - Math.log(vMin))) / (Math.log(vMax) - Math.log(vMin)));";
  const MUTANTS = [
    ["the rows keep one pitch whatever the stage", "if (!(slack(1) > 1)) return 1;", "return 1;", null, null, { width: 1024, height: 768 }],
    ["the side list header ignores the switch", 'h("span", null, "Class"), h("span", null, meas().label)', 'h("span", null, "Class"), h("span", null, "Premium")'],
    ["volume ignored for height", 'if (measure === "volume") return t.volN ? t.vol : null;', "if (false) return null;"],
    ["a class with no count drawn as zero", "return t.volN ? t.vol : null;", "return t.vol;"],
    ["an empty class drawn as zero", 'return t.n ? (measure === "lean" ? t.net : t.prem) : null;', 'return t.n ? (measure === "lean" ? t.net : t.prem) : 0;'],
    ["net lean height is premium", 'return t.n ? (measure === "lean" ? t.net : t.prem) : null;', "return t.n ? t.prem : null;"],
    ["heights off the log scale", HEIGHT_LINE, "return hmax * (H_FLOOR + ((1 - H_FLOOR) * (a - vMin)) / (vMax - vMin));"],
    ["heights with no floor", HEIGHT_LINE, "return hmax * ((Math.log(a) - Math.log(vMin)) / (Math.log(vMax) - Math.log(vMin)));"],
    ["the dense floor keeps its full height", "const hmax = (phone ? HMAX_PHONE : HMAX) * (dense ? (W >= 1400 || phone ? DENSE_H : DENSE_H * 0.7) : 1);", "const hmax = phone ? HMAX_PHONE : HMAX;", null, null, { width: 390, height: 844 }],
    ["sector ETFs counted as index funds", 'else if (ETF_OF.has(T)) tile = tiles.get("etf:" + T);', 'else if (ETF_OF.has(T)) tile = tiles.get("funds:SPY");'],
    ["the whole window goes to one side", "tile.up += up; tile.down += down; tile.nx += nx;", "tile[up > down ? 'up' : down > up ? 'down' : 'nx'] += r.prem;"],
    ["calls and puts swapped", "tile.up += up; tile.down += down; tile.nx += nx;", "tile.up += down; tile.down += up; tile.nx += nx;"],
    ["share of the wrong total", "t.share = total > 0 && t.n ? t.prem / total : null;", "t.share = total > 0 && t.n ? t.prem / (2 * total) : null;"],
    ["stocks split by sector without the universe", 'const sec = !uniOk ? STOCK_UNREAD : secOf.get(T) || STOCK_NONE;', "const sec = secOf.get(T) || STOCK_NONE;", { status: "pending" }],
    ["a pillar drawn off its projection", "Object.assign(s, { ped, px: top.x,", "Object.assign(s, { ped, px: top.x + 6,"],
    ["the side list ranked upward", "Math.abs(valueOf(b, measure)) - Math.abs(valueOf(a, measure)) || (a.id < b.id ? -1 : 1));\n      const rows = rank.concat", "Math.abs(valueOf(a, measure)) - Math.abs(valueOf(b, measure)) || (a.id < b.id ? -1 : 1));\n      const rows = rank.concat"],
    ["labels never declutter", "if (kept.some((k) => !(tie && k.tie === tie) && hit(k.box, b))) continue;", "if (false) continue;", null, null, { width: 1024, height: 768 }],
    ["a window without a premium counted", "if (!r || typeof r.t !== \"string\" || !isNum(r.prem) || !(r.prem > 0)) { dropped++; return; }", "if (!r || typeof r.t !== \"string\") { dropped++; return; }"],
    ["names ranked by name", "lean: leanOf(x.up - x.down, x.prem, x.up + x.down) })).sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1));", "lean: leanOf(x.up - x.down, x.prem, x.up + x.down) })).sort((a, b) => (a.t < b.t ? -1 : 1));"],
    ["residual stocks sorted among the named sectors", "ts.sort((a, b) => lastOf(a) - lastOf(b) || b.prem - a.prem", "ts.sort((a, b) => b.prem - a.prem", U3, A3],
    ["the lean over the whole premium", "const r = net / sided;", "const r = net / prem;"],
    ["a mixed band put back", 'cat: r > 0 ? "up" : r < 0 ? "down" : "level"', 'cat: r > 0.1 ? "up" : r < -0.1 ? "down" : "level"'],
    ["index option roots folded into one class", "else if (OTHER_OF.get(T) === INDEX_CLASS) tile = indexTile(rootOf(T));", "else if (false) tile = null;", U2, A2],
    ["the index funds and roots on separate lines", 'MERGE = [["funds", "index"]]', "MERGE = []", U2, A2],
    ["lines never staggered", "lines[i].ox = brick(lines[i], lines[i - 1], hOf);", "lines[i].ox = 0;", UP, AP],
    ["a line staggered to hide the most", "if (c < bc - 1e-9) { best = o; bc = c; }", "if (c > bc + 1e-9) { best = o; bc = c; }", UP, AP],
    ["the occlusion of a unit-wide pillar", "Math.max(0, 1 - Math.abs(xa[i] - xb[j]) / PIL)", "Math.max(0, 1 - Math.abs(xa[i] - xb[j]))"],
    ["rows in group order whatever their height", "sort((a, b) => b.top - a.top || a.i - b.i)", "sort((a, b) => a.i - b.i)"],
    ["the phone line drops the leading pillar", "return W < 640 && top ? top : (best ?", "return (best ?", null, null, { width: 390, height: 844 }],
    ["the legend loses its reason", ", squeezed to show small classes. Heights rank, not ratios", ". Heights rank, not ratios"],
    ["the linear toggle draws the log scale", "if (scale === \"linear\") return (a / vMax) * hmax;", "if (false) return (a / vMax) * hmax;", null, null, null, "linear"],
  ];
  const MA = JSON.parse(JSON.stringify(plainAlerts));
  MA.rows = MA.rows.map((x) => (x.t === "GLD" ? { ...x, size: null } : x));
  MA.rows.push({ ...MA.rows[0], prem: null });
  for (const [name, from, to, uni, world, vp, scale] of MUTANTS) {
    ok(SRC.includes(from), `mutant "${name}" anchors on the served module`);
    const U = uni || universe, A = world || MA, E = expected(A, U);
    let why = null, context = null;
    try {
      const r = await open({ patch: { [JS]: [[from, to]] }, alerts: A, universe: U, ...(vp ? { viewport: vp } : {}), ...(scale ? { hash: "#view=floor&basis=flagged&scale=" + scale } : {}) });
      context = r.context;
      for (const m of MEASURES) {
        if (why) break;
        if (m !== "premium") await pick(r.page, m);
        why = verify(await r.page.evaluate(INSPECT), E, m, { phone: Boolean(vp && vp.width < 640), scale: scale || "log" })[0] || null;
      }
    } catch (e) { why = "threw: " + String(e.message).split("\n")[0]; }
    console.log("  planted " + name + ": " + (why || "NOT CAUGHT").slice(0, 120));
    ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS THE KNOWN-ANSWER CHECKS`);
    if (context) await context.close();
  }

  {
    const FUND_ROWS = [
      ...FUNDS.map((t) => ["funds:" + t, [t]]),
      ...INDEX_ROOTS.map((r) => ["index:" + r, INDEX_LIST.filter((t) => ROOT_OF.get(t) === r)]),
      ...Object.entries(L.FLOOR_FUNDS.other).filter(([c]) => c !== "Index options").map(([c, l]) => ["other:" + c, l]),
      ...[...ETFS.keys()].map((t) => ["etf:" + t, [t]]),
    ];
    const NOW = Date.parse("2026-09-29T20:50:00.000Z");
    const sessExpected = (block) => {
      const out = new Map();
      for (const [id, tickers] of FUND_ROWS) {
        const e = { id, prem: 0, premN: 0, vol: 0, volN: 0, net: 0, netN: 0, lnet: 0, lprem: 0, lsided: 0, lN: 0, read: 0, of: 0, partVol: false, group: id.split(":")[0], label: id.split(":")[1] };
        for (const t of tickers) {
          if (L.ROOT_ALIAS[t]) continue;
          e.of++;
          const r = block.rows[t];
          if (!r || r.why || r.alias) continue;
          e.read++;
          const hasP = r.cp !== null && r.pp !== null, hasV = r.cv !== null && r.pv !== null, hasL = r.bu !== null && r.be !== null;
          if (hasP) { e.prem += r.cp + r.pp; e.premN++; }
          if (hasV) { e.vol += r.cv + r.pv; e.volN++; }
          if (hasL) { e.net += r.bu - r.be; e.netN++; }
          if (hasL && hasP) { e.lnet += r.bu - r.be; e.lprem += r.cp + r.pp; e.lsided += r.bu + r.be; e.lN++; }
        }
        e.value = { premium: e.premN ? e.prem : null, volume: e.volN ? e.vol : null, lean: e.netN ? e.net : null };
        e.lean = e.lN ? leanRef(e.lnet, e.lprem, e.lsided) : null;
        out.set(id, e);
      }
      const sw = block.sweep && block.sweep.session === block.session && block.sweep.classes ? block.sweep : null;
      if (sw) {
        for (const [key, c] of Object.entries(sw.classes)) {
          const id = key.startsWith("stock:") ? "stocks:" + key.slice(6) : key === "etfs" ? "other:Other ETFs" : key === "indices" ? "index:Other indices" : null;
          if (!id) continue;
          const prem = c.cp + c.pp;
          const e = { id, group: id.split(":")[0], label: key.startsWith("stock:") ? SHORT[key.slice(6)] || key.slice(6) : id.split(":")[1], sweep: true, prem, premN: 1, vol: c.vols ? c.cv + c.pv : 0, volN: c.vols ? 1 : 0, partVol: Boolean(c.vols && c.vols < c.n), net: c.sided ? c.bu - c.be : 0, netN: c.sided ? 1 : 0, read: 1, of: 1, names: c.n };
          e.value = { premium: prem, volume: c.vols ? c.cv + c.pv : null, lean: c.sided ? c.bu - c.be : null };
          e.lean = c.sided ? leanRef(c.bu - c.be, prem, c.bu + c.be) : null;
          out.set(id, e);
        }
      }
      const drawnList = [...out.values()];
      const drawn = drawnList.reduce((a, e) => a + (e.premN ? e.prem : 0), 0);
      const market = sw && sw.market ? sw.market.cp + sw.market.pp : null;
      let over = null, rest = null;
      if (market !== null) {
        const left = market - drawn;
        if (left < -0.005 * market) over = -left;
        else if (left > 0) {
          const vols = drawnList.every((e) => !e.premN || (e.volN && !e.partVol));
          const mv = sw.market.cv !== null && sw.market.pv !== null ? sw.market.cv + sw.market.pv : null;
          const drawnV = drawnList.reduce((a, e) => a + (e.volN ? e.vol : 0), 0);
          const volOk = vols && mv !== null && mv - drawnV >= -0.005 * mv;
          rest = { id: "rest:market", group: "rest", label: "Not read", prem: left, premN: 1, read: 1, of: 1, value: { premium: left, volume: volOk ? Math.max(0, mv - drawnV) : null, lean: null }, lean: null, why: "rest" };
          out.set(rest.id, rest);
        }
      }
      const total = market !== null && over === null ? market : drawn;
      for (const e of out.values()) e.share = total > 0 && e.premN ? e.prem / total : null;
      const byPrem = (a, b) => residualRank(a) - residualRank(b) || (b.value.premium === null ? -1 : b.value.premium) - (a.value.premium === null ? -1 : a.value.premium) || (a.label < b.label ? -1 : 1);
      const order = [];
      const all = [...out.values()];
      order.push(...all.filter((e) => e.group === "funds").map((e) => e.id));
      order.push(...all.filter((e) => e.group === "index").sort((a, b) => (INDEX_ROOTS.includes(a.label) ? INDEX_ROOTS.indexOf(a.label) : INDEX_ROOTS.length) - (INDEX_ROOTS.includes(b.label) ? INDEX_ROOTS.indexOf(b.label) : INDEX_ROOTS.length)).map((e) => e.id));
      order.push(...all.filter((e) => e.group === "other").sort(byPrem).map((e) => e.id));
      order.push(...all.filter((e) => e.group === "stocks").sort(byPrem).map((e) => e.id));
      order.push(...all.filter((e) => e.group === "etf").map((e) => e.id));
      if (rest) order.push(rest.id);
      const tiles = order.map((id) => out.get(id));
      return { byId: out, order, total, tiles, groups: GROUPS.filter((g) => tiles.some((t) => t.group === g)), sweep: sw, market, over, rest: rest ? rest.prem : null, drawn };
    };
    const INSPECT_F = () => {
      const host = document.getElementById("mkFloor");
      const api = window.FlowsUI.floor && window.FlowsUI.floor.of(host);
      if (!api) return { none: true };
      const M = api.model(), SC = api.scene(), cv = host.querySelector("canvas").getBoundingClientRect(), mod = document.getElementById("mkFloorCard").getBoundingClientRect();
      const sub = document.getElementById("mkFloorSub");
      return {
        state: host.querySelector(".mk-fl").dataset.state, basis: M ? M.basis : null, measure: api.measure_(), hash: location.hash, sub: sub ? sub.textContent : null,
        readShown: (() => { const n = host.querySelector(".mk-fl-read"); return n.getClientRects().length ? { text: n.innerText, cut: n.scrollHeight > n.clientHeight + 1 } : null; })(), subShown: Boolean(sub && sub.getClientRects().length),
        read: host.querySelector(".mk-fl-read").textContent, note: host.querySelector(".mk-fl-note").textContent, legend: host.querySelector(".mk-fl-leg").textContent, empty: host.querySelector(".mk-fl-empty").textContent,
        funds: M && M.funds ? { src: M.funds.src, previous: M.funds.previous, session: M.funds.session, readAt: M.funds.readAt } : null, fundsWhy: M ? M.fundsWhy : null,
        acct: M ? { market: M.market, rest: M.rest, drawn: M.drawn, over: M.over, total: M.total } : null,
        tiles: M ? M.tiles.map((t) => ({ id: t.id, group: t.group, label: t.label, basis: t.basis, n: t.n, v: window.FlowsUI.floor.valueOf(t, api.measure_()), lean: t.lean ? t.lean.cat : null, ratio: t.lean ? t.lean.ratio : null, cover: t.lean ? t.lean.cover : null, why: t.leanWhy || null, share: t.share, sess: t.sess ? { read: t.sess.read, of: t.sess.of, prem: t.sess.prem, premN: t.sess.premN, vol: t.sess.vol, volN: t.sess.volN, net: t.sess.net, gross: t.sess.gross, netN: t.sess.netN, whys: t.sess.whys, alias: t.sess.alias } : null })) : [],
        scene: SC ? { hmax: SC.hmax, vMax: SC.vMax, vMin: SC.vMin, scale: SC.scale, hFloor: SC.hFloor, W: SC.W, phone: SC.phone, lines: SC.lines, tiles: SC.tiles.map((s) => ({ id: s.id, row: s.row, col: s.col, x: s.x, v: s.v, h: s.h, lean: s.lean, cap: s.cap, box: s.box })) } : null,
        labels: api.labels().labels.map((l) => ({ text: l.text, box: l.box })), dropped: api.labels().dropped,
        hits: [...host.querySelectorAll(".mk-fl-hit")].map((b) => ({ id: b.dataset.id, label: b.getAttribute("aria-label"), tab: b.tabIndex })),
        seg: [...document.querySelectorAll("#mkFloorCard .ui-seg")].map((sg) => [...sg.querySelectorAll(".ui-seg-i")].map((b) => [b.textContent, b.getAttribute("aria-selected"), b.disabled, b.title])),
        canvas: { w: cv.width, h: cv.height, left: cv.left, top: cv.top }, mod: { bottom: mod.bottom, right: mod.right },
        page: { sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth },
        side: (() => { const sd = host.querySelector(".mk-fl-side"); return sd ? { hidden: sd.hidden, head: (sd.querySelector("h3") || {}).textContent || "", items: [...sd.querySelectorAll(".mk-fl-list li")].map((li) => li.children[0].textContent), vals: [...sd.querySelectorAll(".mk-fl-list li")].map((li) => li.children[1].textContent), valTitles: [...sd.querySelectorAll(".mk-fl-list li")].map((li) => li.children[1].getAttribute("title")), cols: [...sd.querySelectorAll(".mk-fl-lh span")].map((x) => x.textContent), colTitle: (sd.querySelector(".mk-fl-lh span:nth-child(3)") || {}).title || null, colCut: [...sd.querySelectorAll(".mk-fl-lh span")].some((x) => x.scrollWidth > x.clientWidth + 1), more: (sd.querySelector(".mk-fl-sn") || {}).textContent || "" } : null; })(),
        volCell: (() => { const t = [...host.querySelectorAll(".mk-fl-t")].find((x) => /whole-session premium/.test(x.querySelector("caption").textContent)); if (!t) return null; const hd = [...t.querySelectorAll("thead th")].map((x) => x.textContent); const r = [...t.querySelectorAll("tbody tr")].find((x) => x.dataset.id === "rest:market"); if (!r) return null; const c = r.children[hd.indexOf("Volume")]; return { text: c.textContent, title: c.getAttribute("title") }; })(),
        tables: [...host.querySelectorAll(".mk-fl-t")].map((t) => t.querySelector("caption").textContent),
      };
    };
    const verifyF = (f, block, measure, { scale = "log" } = {}) => {
      const bad = [];
      const need = (c, m) => { if (!c) bad.push(m); };
      if (f.none || !f.scene) return ["the floor did not mount"];
      const X = sessExpected(block);
      const phone = f.scene.phone;
      need(f.state === "ok" && f.basis === "session" && f.measure === measure, `state ${f.state}, basis ${f.basis}, measure ${f.measure}`);
      need(f.tiles.map((t) => t.id).join("|") === X.order.join("|"), "tile order " + f.tiles.map((t) => t.id).join("|") + " is not " + X.order.join("|"));
      if (!X.sweep) need(!f.tiles.some((t) => t.group === "stocks"), "a stock tile is drawn in the session basis with no sweep");
      for (const t of f.tiles) {
        const e = X.byId.get(t.id);
        if (!e) { bad.push("unexpected tile " + t.id); continue; }
        need(t.sess && t.sess.read === e.read && t.sess.of === e.of, `${t.id} reads ${t.sess && t.sess.read} of ${t.sess && t.sess.of}, expected ${e.read} of ${e.of}`);
        need(t.v === e.value[measure] || (t.v === null && e.value[measure] === null) || (t.v !== null && e.value[measure] !== null && Math.abs(t.v - e.value[measure]) < 1e-6), `${t.id} ${measure} ${t.v} against ${e.value[measure]}`);
        const el = e.lean;
        need((t.lean || null) === (el ? el.cat : null) && (!el || (Math.abs(t.ratio - el.ratio) < 1e-9 && Math.abs(t.cover - el.cover) < 1e-9)) && (e.why ? t.why === e.why : true), `${t.id} lean ${JSON.stringify([t.lean, t.ratio, t.cover, t.why])} against ${JSON.stringify([el && el.cat, el && el.ratio, el && el.cover, e.why || null])}`);
        need((t.share === null && e.share === null) || Math.abs(t.share - e.share) < 1e-9, `${t.id} share ${t.share} against ${e.share}`);
      }
      if (X.market !== null && X.over === null) {
        const sum = f.tiles.reduce((a, t) => a + (t.share || 0), 0);
        need(Math.abs(sum - 1) < 1e-9, "THE SHARES OF THE FLOOR ADD TO " + sum + ", NOT TO THE WHOLE MARKET");
        need(Math.abs(f.acct.market - X.market) < 1 && Math.abs((f.acct.rest || 0) - (X.rest || 0)) < 1 && Math.abs(f.acct.drawn - X.drawn) < 1, "the account " + JSON.stringify(f.acct) + " against market " + X.market + ", drawn " + X.drawn + ", rest " + X.rest);
      }
      const { vMax, vMin } = scaleRef(X, measure);
      const hmaxE = hmaxRef(linesOf(X, phone).length, f.scene.W, phone);
      need(Math.abs(f.scene.vMax - vMax) < 1e-6 && Math.abs(f.scene.vMin - vMin) < 1e-6, `the scale is ${f.scene.vMin} to ${f.scene.vMax}, expected ${vMin} to ${vMax}`);
      need(f.scene.scale === scale && Math.abs(f.scene.hFloor - H_FLOOR) < 1e-12 && Math.abs(f.scene.hmax - hmaxE) < 1e-9, `the floor draws ${f.scene.scale} heights to ${f.scene.hmax} with a floor of ${f.scene.hFloor}, the rule is ${scale} to ${hmaxE} with ${H_FLOOR}`);
      for (const x of placement(f.scene, X, phone)) bad.push(x);
      for (const s of f.scene.tiles) {
        const e = X.byId.get(s.id);
        if (!e) continue;
        const v = e.value[measure];
        if (v === null) need(s.v === null && s.h === 0, `${s.id} has no figure and is not a flat dash`);
        else need(Math.abs(s.h - heightRef(v, vMin, vMax, hmaxE, scale)) < 1e-9, `${s.id} is not at its height on the session scale`);
      }
      const closing = !X.sweep ? /Stocks are not drawn: the market sweep was not read for this session\./ : X.over !== null ? /The classes read add to \S+ more than the feed's own market total, so no remainder is drawn\./ : X.market === null ? /The feed's own market total was not read/ : /Every dollar: the classes drawn hold \S+ of the market's \S+/;
      need(closing.test(f.note), "the caption does not account for the market: " + f.note);
      need(f.page.sh <= f.page.ih + 1 && f.page.sw <= f.page.iw, "the page scrolls");
      need(f.canvas.top + f.canvas.h <= f.mod.bottom + 1 && f.canvas.left + f.canvas.w <= f.mod.right + 1, "the canvas leaves its module");
      for (const s of f.scene.tiles) need(s.box[0] >= -1 && s.box[2] <= f.canvas.w + 1 && s.box[3] <= f.canvas.h + 1, `${s.id} leaves the canvas`);
      let over = 0, firstPair = "";
      f.labels.forEach((a, i) => f.labels.forEach((b, j) => { if (j > i && a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]) { over++; if (!firstPair) firstPair = ` (first: "${a.text}" and "${b.text}")`; } }));
      need(!over, over + " labels overlap" + firstPair);
      return bad;
    };
    const full = nightlyFunds();
    const pickBasis = async (page, label) => { await page.locator("#mkFloorCard .ui-seg-i", { hasText: label }).click(); await page.waitForFunction((k) => window.FlowsUI.floor.of(document.getElementById("mkFloor")).basis() === k, label.toLowerCase(), { timeout: 8000 }); await page.waitForTimeout(350); };

    {
      const on = PAGES.marketPage({ username: "u", owner: true, scenes: true, funds: true }), off = PAGES.marketPage({ username: "u", owner: true, scenes: true });
      ok(on.includes('<div class="mk" id="mk" data-funds="on">') && !off.includes("data-funds"), "THE SWITCH: the page carries data-funds only when it is on");
      eq(on.replace(' data-funds="on"', ""), off, "and with it off the served HTML is today's, byte for byte");
      eq(PAGES.marketPage({ username: "u", owner: true, scenes: true, funds: false }), off, "an explicit false is the same page");
    }

    for (const [w, h] of [[1920, 1080], [1440, 820], [1024, 768], [390, 844]]) {
      const { context, page, errors } = await open({ viewport: { width: w, height: h }, coarse: w < 500, funds: { market: full, live: null, now: NOW }, hash: "#view=floor&basis=session" });
      for (const m of MEASURES) {
        if (m !== "premium") await pick(page, m);
        const f = await page.evaluate(INSPECT_F);
        eq(verifyF(f, full, m), [], `${w}x${h} SESSION ${m}: EVERY FUND TILE HAS A FIGURE, AT ITS HEIGHT ON ONE SESSION SCALE, COLOURED BY THE NET RATIO, NOTHING OVERLAPS OR SCROLLS`);
        ok(f.tiles.length === 4 + 6 + 5 + 11 && f.tiles.filter((t) => t.v === null).every((t) => t.id === "index:" + FUNDS_FAKE_EMPTY_ROOT), `${w}x${h} ${m}: all ${f.tiles.length} fund tiles carry a value but the index root the feed returned no row for`);
        await shot(page, `floor-session-${m}-${w}`);
      }
      eq(errors, [], `${w}: no page error in the session basis`);
      await context.close();
    }

    {
      const { context, page } = await open({ funds: { market: full, live: null, now: NOW }, hash: "#view=floor&basis=session" });
      const f = await page.evaluate(INSPECT_F);
      ok(/^Session · 2026-09-29 · read 23:41 TRT$/.test(f.sub), `THE SUBTITLE names the figures' own session and prints the read time in TRT on a pinned clock: ${f.sub}`);
      ok(f.hits[0].label.includes("Session · 2026-09-29 · read 23:41 TRT") && /the feed's screener row/.test(f.hits[0].label), "and the hit sentence of a pillar names the basis, the time and the source in plain words");
      ok(!/\bvendor\b|\btape\b|at ask|at bid/i.test(f.read + f.note + f.legend + f.hits.map((x) => x.label).join(" ")), "no provider wording in the readout, the caption or any pillar");
      eq(f.seg.map((g) => g.map((x) => x[0])), [["Flagged", "Session"], ["Premium", "Volume", "Net lean"]], "the Basis control sits beside the Height control");
      eq(f.seg[0].map((x) => x[1]), ["false", "true"], "and starts on Session when the address says so");
      const hitOf = (id) => (f.hits.find((x) => x.id === id) || { label: "" }).label;
      ok(/SPXW counted under SPX/.test(hitOf("index:SPX")) && /NDXP counted under NDX/.test(hitOf("index:NDX")) && /RUTW counted under RUT/.test(hitOf("index:RUT")) && /MRUT counted under RUT/.test(hitOf("index:RUT")) && hitOf("index:" + FUNDS_FAKE_EMPTY_ROOT).includes(L.FUND_WHY.no_row),
        `each index option root is its own pillar and says which weekly roots are counted under it, and the root the feed returned no row for says so: ${hitOf("index:SPX").slice(0, 160)} / ${hitOf("index:" + FUNDS_FAKE_EMPTY_ROOT).slice(0, 160)}`);
      const spy = f.hits.find((x) => x.id === "funds:SPY");
      ok(/Fixture Funds/.test(spy.label) && /holdings/.test(spy.label) && /top sectors Technology 30%/.test(spy.label) && /top countries United States 90%/.test(spy.label) && /net (creations|redemptions)/.test(spy.label), `the pillar of a fund with a description prints issuer, holdings, sectors, countries and share change: ${spy.label.slice(0, 220)}`);
      ok(!/assets under|AUM|expense/i.test(spy.label), "and never an amount whose unit the feed does not state");
      eq(f.tables.length, 2, "two tables stand behind the pillars");
      ok(/whole-session premium/.test(f.tables[0]) && /beside their flagged premium/.test(f.tables[1]), "ranked by the session, the second beside the flagged premium");
      ok(f.side && /^Classes by session/.test(f.side.head), "the side list is headed by the session basis");
      await context.close();
    }

    {
      const { context, page } = await open({ funds: { market: full, live: null, now: NOW } });
      let f = await page.evaluate(INSPECT_F);
      eq(f.basis, "session", "BASIS: WITH A USABLE FUNDS BLOCK AND NO CHOICE MADE, THE FLOOR OPENS ON THE WHOLE SESSION");
      eq(f.hash, "", "with nothing written to the address, since the reader chose nothing");
      eq(f.sub, "Session · 2026-09-29 · read 23:41 TRT", "and the subtitle names the figures' session and its TRT read time");
      eq(verifyF(f, full, "premium"), [], "every fund pillar stands on the session scale");
      const heldRow = [...L.FLOOR_FUNDS.funds, ...L.FLOOR_FUNDS.etf].filter((t) => full.rows[t] && Number.isInteger(full.rows[t].cp));
      ok(heldRow.length === 15 && heldRow.every((t) => { const tile = f.tiles.find((x) => x.label === t); return tile && tile.v !== null && tile.v > 0; }),
        "NO FUND TILE IS EMPTY WHILE THE BLOCK HOLDS ITS ROW: every index fund and sector ETF draws a pillar");
      ok(!f.tiles.some((t) => t.group === "stocks"), "the stock row is not drawn in the session basis");
      await pickBasis(page, "Flagged");
      f = await page.evaluate(INSPECT_F);
      eq(f.hash, "#view=floor&basis=flagged", "THE FLAGGED BASIS IS ONE CLICK AWAY, and the choice is written to the address");
      eq(f.sub.replace(/\d{4}-\d{2}-\d{2}/, "D"), "Flagged windows · D", "and the subtitle names the basis and the session");
      ok(f.tiles.some((t) => t.group === "stocks") && f.tiles.length > 21, "the flagged basis keeps the stock row and draws every class");
      const unflagged = f.tiles.filter((t) => t.group !== "stocks" && t.n === 0);
      ok(unflagged.length >= 5, `${unflagged.length} fund tiles have no flagged window`);
      const X0 = sessExpected(full);
      ok(unflagged.every((t) => t.v === null) && f.scene.tiles.filter((s) => unflagged.some((t) => t.id === s.id)).every((s) => s.h === 0 && (X0.byId.get(s.id).premN ? /^Session \$/.test(s.cap) : s.cap === "Session \u2014")), "and each is the dashed tile with its session figure as a caption, never a pillar, a dash where the session has none");
      const x = unflagged[0], xe = sessExpected(full).byId.get(x.id);
      ok(f.hits.find((h2) => h2.id === x.id).label.includes("Session " + (await page.evaluate((v) => window.FlowsUI.F.money(v), xe.prem))), "and the pillar's sentence carries that figure beside its flagged state");
      ok(f.scene.tiles.filter((s) => !unflagged.some((t) => t.id === s.id) && s.v !== null).length > 0, "tiles with windows keep their flagged heights");
      await page.locator("#mkFloorCard .ui-seg-i", { hasText: "Flagged" }).focus();
      await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).basis() === "session", null, { timeout: 8000 });
      await page.waitForTimeout(350);
      f = await page.evaluate(INSPECT_F);
      eq(f.hash, "#view=floor&basis=session", "BASIS BY ARROW KEY: ArrowRight on Flagged picks Session and writes the address");
      eq(verifyF(f, full, "premium"), [], "and draws the session scale");
      await page.locator("#mkFloorCard .ui-seg-i", { hasText: "Session" }).focus();
      await page.keyboard.press("ArrowLeft");
      await page.waitForFunction(() => window.FlowsUI.floor.of(document.getElementById("mkFloor")).basis() === "flagged", null, { timeout: 8000 });
      await page.waitForTimeout(350);
      f = await page.evaluate(INSPECT_F);
      eq(f.hash, "#view=floor&basis=flagged", "BASIS BY ARROW KEY: ArrowLeft returns to the flagged windows and says so in the address");
      await page.reload();
      await page.waitForFunction(() => { const h2 = document.getElementById("mkFloor"); return h2 && window.FlowsUI.floor && window.FlowsUI.floor.of(h2) && window.FlowsUI.floor.of(h2).scene() !== null; }, null, { timeout: 15000 });
      await page.waitForTimeout(400);
      f = await page.evaluate(INSPECT_F);
      eq([f.basis, f.hash], ["flagged", "#view=floor&basis=flagged"], "THE ADDRESS ROUND TRIP: a reload keeps the reader's flagged choice over the session default");
      await pickBasis(page, "Session");
      await page.reload();
      await page.waitForFunction(() => { const h2 = document.getElementById("mkFloor"); return h2 && window.FlowsUI.floor && window.FlowsUI.floor.of(h2) && window.FlowsUI.floor.of(h2).scene() !== null; }, null, { timeout: 15000 });
      await page.waitForTimeout(400);
      f = await page.evaluate(INSPECT_F);
      eq([f.basis, f.hash], ["session", "#view=floor&basis=session"], "and a reload opens on a session the reader picked");
      await context.close();
    }

    const keepRun = async (opts) => {
      const { context, page } = await open({ nokeep: true, ...opts, funds: { market: full, live: null, now: NOW }, hash: "#view=floor&basis=flagged" });
      const out = { bad: [] };
      const act = () => page.evaluate(() => { const a = document.activeElement; return { tag: a ? a.tagName : null, text: a && a.classList.contains("ui-seg-i") ? a.textContent : null, sel: a ? a.getAttribute("aria-selected") : null, role: a ? a.getAttribute("role") : null }; });
      await page.evaluate(() => { window.__b = document.querySelectorAll("#mkFloorCard .ui-seg")[0]; window.__h = document.querySelectorAll("#mkFloorCard .ui-seg")[1]; });
      const same = () => page.evaluate(() => ({ b: window.__b === document.querySelectorAll("#mkFloorCard .ui-seg")[0] && window.__b.isConnected, h: window.__h === document.querySelectorAll("#mkFloorCard .ui-seg")[1] && window.__h.isConnected }));
      const waitBasis = (k) => page.waitForFunction((v) => window.FlowsUI.floor.of(document.getElementById("mkFloor")).basis() === v, k, { timeout: 4000 }).then(() => true, () => false);
      await page.locator("#mkFloorCard .ui-seg-i", { hasText: "Flagged" }).focus();
      for (const [key, want, text] of [["ArrowRight", "session", "Session"], ["ArrowLeft", "flagged", "Flagged"], ["ArrowRight", "session", "Session"]]) {
        await page.keyboard.press(key);
        if (!(await waitBasis(want))) { out.bad.push(key + " did not switch the basis to " + want); break; }
        await page.waitForTimeout(350);
        const g = await act();
        if (g.text !== text || g.sel !== "true" || g.role !== "tab") out.bad.push(key + " leaves focus on " + JSON.stringify(g));
        const sm = await same();
        if (!sm.b) out.bad.push("the Basis control was replaced by " + key);
        if (!sm.h) out.bad.push("the Height control was detached by " + key);
      }
      await page.locator("#mkFloorCard .ui-seg-i", { hasText: "Premium" }).focus();
      await page.evaluate(() => { window.__p = document.activeElement; window.__m = 0; window.__o = new MutationObserver((l) => { window.__m += l.length; }); window.__o.observe(document.querySelector(".mk-fl-read"), { childList: true, characterData: true, subtree: true }); });
      for (let i = 0; i < 3; i++) { await page.evaluate(() => { const api = window.FlowsUI.floor.of(document.getElementById("mkFloor")); api.setBasis(api.basis()); }); await page.waitForTimeout(250); }
      const st = await page.evaluate(() => ({ same: document.activeElement === window.__p && window.__p.isConnected, body: document.activeElement === document.body, muts: window.__m }));
      if (!st.same || st.body) out.bad.push("a refresh moved focus off the Premium tab: " + JSON.stringify(st));
      if (st.muts !== 0) out.bad.push("a refresh with unchanged data wrote the readout " + st.muts + " times");
      const sm2 = await same();
      if (!sm2.h || !sm2.b) out.bad.push("a refresh replaced or detached a control: " + JSON.stringify(sm2));
      await page.evaluate(() => { window.FlowsUI.floor.of(document.getElementById("mkFloor")).setBasis("flagged"); });
      await page.waitForTimeout(300);
      const after = await page.evaluate(() => window.__m);
      if (!(after >= 1)) out.bad.push("a change of basis did not write the readout");
      await context.close();
      return out.bad;
    };
    eq(await keepRun({}), [], "FOCUS STAYS ON THE SEGMENTED CONTROL THE READER OPERATED, REPEAT ARROWS WORK, A REFRESH MOVES NOTHING AND WRITES THE READOUT ONLY WHEN IT CHANGES");
    for (const [name, from, to] of [
      ["the Basis control is rebuilt on every refresh", "if (basisSeg && key === basisKey) {", "if (false) {"],
      ["a refresh detaches and re-inserts the Height control", [["for (const c of [...segBox.children]) if (c !== seg && c !== basisSeg) c.remove();\n      if (basisSeg && basisSeg.parentNode !== segBox) segBox.prepend(basisSeg);\n      if (seg.parentNode !== segBox) segBox.append(seg);", "segBox.replaceChildren(...(basisSeg ? [basisSeg, seg] : [seg]));"], ["basisSeg.pick(at); return; }", "basisSeg.pick(at); mountSegs(); return; }"]]],
      ["the readout is written on every refresh", "if (read.textContent !== s) read.textContent = s;", "read.textContent = s;"],
    ]) {
      const pairs = Array.isArray(from) ? from : [[from, to]];
      for (const [p] of pairs) ok(SRC.includes(p), "planted build " + name + " anchors on the served module");
      const bad = await keepRun({ patch: { [JS]: pairs } });
      console.log("  planted " + name + ": " + (bad[0] || "NOT CAUGHT").slice(0, 120));
      ok(bad.length > 0, "THE PLANTED WRONG BUILD " + name + " FAILS THE FOCUS CHECKS");
    }

    {
      const quiet = alertsFixture({ n: 0, seed: 2, names: NAMES });
      const { context, page } = await open({ alerts: quiet, funds: { market: full, live: null, now: NOW } });
      const f = await page.evaluate(INSPECT_F);
      ok(f.basis === "session" && f.state === "ok" && f.tiles.length === 26, "NO FLAGGED WINDOW AT ALL: the floor opens on the session basis instead of an empty message");
      eq(verifyF(f, full, "premium"), [], "and it is the same session picture");
      await context.close();
    }

    {
      const dropped = nightlyFunds({ drop: L.FLOOR_FUNDS.other.Volatility });
      const { context, page } = await open({ funds: { market: dropped, live: null, now: NOW }, hash: "#view=floor&basis=session" });
      for (const m of MEASURES) {
        if (m !== "premium") await pick(page, m);
        const f = await page.evaluate(INSPECT_F);
        eq(verifyF(f, dropped, m), [], `A CLASS WITH NO ROW (${m}): the one dashed fund tile is a flat dash and every other is as expected`);
        const dashed = f.tiles.filter((t) => t.v === null);
        eq(dashed.map((t) => t.id), ["index:" + FUNDS_FAKE_EMPTY_ROOT, "other:Volatility"], `${m}: Volatility and the root with no row are the only dashed fund tiles`);
        ok(f.hits.find((x) => x.id === "other:Volatility").label.includes(L.FUND_WHY.no_row), `${m}: and its readout prints the reason sentence`);
      }
      await pick(page, "premium");
      await page.locator('.mk-fl-hit[data-id="other:Volatility"]').click();
      await page.waitForTimeout(300);
      const f2 = await page.evaluate(INSPECT_F);
      ok(f2.side && f2.side.items.length >= 3, "the side list of the dashed class lists its funds");
      await context.close();
    }

    {
      const prevBlock = nightlyFunds({ session: "2026-09-28", readAt: "2026-09-28T20:41:00.000Z" });
      const { context, page } = await open({ funds: { market: prevBlock, live: null, now: NOW }, hash: "#view=floor&basis=session" });
      const f = await page.evaluate(INSPECT_F);
      eq(f.sub, "Previous session · 2026-09-28 · read 2026-09-28 23:41 TRT", "PREVIOUS SESSION: the subtitle says so and gives the session date and its TRT read time");
      ok(f.funds && f.funds.previous === true && /not today's/.test(f.note), "the caption says the figures are not today's");
      ok(f.hits.every((x) => x.label.includes("Previous session · 2026-09-28 · read 2026-09-28 23:41 TRT")), "and every pillar carries the label with its date and read time");
      const noHash = await open({ funds: { market: prevBlock, live: null, now: NOW } });
      const g0 = await noHash.page.evaluate(INSPECT_F);
      ok(g0.basis === "session" && /^Previous session · 2026-09-28 · read /.test(g0.sub), "and with no choice made the floor opens on that previous session, labelled, rather than on empty tiles");
      await noHash.context.close();
      await context.close();
      const live = liveFunds({ session: "2026-09-29", at: Date.parse("2026-09-29T20:30:00.000Z") });
      const r = await open({ funds: { market: prevBlock, live, now: NOW }, hash: "#view=floor&basis=session" });
      const g = await r.page.evaluate(INSPECT_F);
      ok(g.funds && g.funds.src === "live" && g.funds.previous === false, "LIVE: a live row of the alerts' session is chosen over an earlier nightly block");
      ok(/^Session · 2026-09-29 · read 23:30 TRT$/.test(g.sub), `and prints its own session and read time: ${g.sub}`);
      await r.context.close();
    }

    {
      const unavailable = { v: 1, status: "unavailable", why: "not_read" };
      const { context, page } = await open({ funds: { market: unavailable, live: null, now: NOW } });
      const f = await page.evaluate(INSPECT_F);
      eq(f.basis, "flagged", "UNAVAILABLE: the floor stays on the flagged windows");
      eq(f.seg[0], [["Flagged", "true", false, ""], ["Session", "false", true, "Whole-session activity was not read tonight."]], "Session is disabled and says why");
      ok(/Whole-session activity was not read tonight\./.test(f.note), "and the caption says so");
      await context.close();
    }

    {
      const { context, page } = await open({});
      const f = await page.evaluate(INSPECT_F);
      eq(f.sub, "Funds, sector ETFs, other classes", "SWITCH OFF: the subtitle is today's");
      eq(f.seg.length, 1, "no Basis control");
      ok(!page.seen.some((u) => /lk\?k=funds/.test(u)), "and no request for the live funds row");
      eq(f.tiles.length, 25, "and the same twenty-five pillars as before");
      await context.close();
    }

    {
      const { context, page } = await open({ funds: { market: full, live: liveFunds(), now: NOW } });
      ok(page.seen.some((u) => /lk\?k=funds/.test(u)), "WITH THE SWITCH ON the page asks for the live funds row at mount");
      await context.close();
    }

    const sweepRows = () => {
      const rows = [];
      const push = (t, type, sector, cp, pp, bu, be, isIndex = false) => rows.push({ ticker: t, issue_type: type, is_index: isIndex, sector, call_premium: String(cp), put_premium: String(pp), call_volume: String(Math.round(cp / 400)), put_volume: String(Math.round(pp / 400)), bullish_premium: String(bu), bearish_premium: String(be) });
      ["Technology", "Healthcare", "Energy", "Financial Services", ""].forEach((sec, k) => { for (let j = 0; j < 6; j++) { const cp = 4e6 * (k + 1) + j * 3e5, pp = 2.5e6 * (j + 1); push("SYX" + (100 + k * 10 + j), "Common Stock", sec, cp, pp, Math.round(cp * 0.42), Math.round(pp * 0.31)); } });
      for (let j = 0; j < 4; j++) push("SYE" + (101 + j), "ETF", null, 3e6 + j * 1e6, 2e6, 1.6e6, 1.1e6);
      for (let j = 0; j < 3; j++) push("SYI" + (101 + j), "Index", null, 9e6 - j * 2e6, 7e6, 4e6, 5e6, true);
      for (const t of ["SPY", "QQQ", "XLK", "SPXW", "GLD"]) push(t, "ETF", null, 5e7, 4e7, 3e7, 2e7);
      return rows;
    };
    const sweepBlock = (factor, { session = full.session, volFactor = 1.3 } = {}) => {
      const rows = sweepRows();
      const probe = sweepAggregate(rows, { session, totals: null, pages: 1 });
      const base = sessExpected(full).tiles;
      const prem = Object.values(probe.classes).reduce((a, c) => a + c.cp + c.pp, 0) + base.reduce((a, e) => a + (e.premN ? e.prem : 0), 0);
      const vol = Object.values(probe.classes).reduce((a, c) => a + c.cv + c.pv, 0) + base.reduce((a, e) => a + (e.volN ? e.vol : 0), 0);
      const M = Math.round(prem * factor), V = Math.round(vol * volFactor);
      const totals = [{ date: "2026-09-26", call_premium: "1", put_premium: "1" }, { date: session, call_premium: String(Math.round(M * 0.47)), put_premium: String(M - Math.round(M * 0.47)), call_volume: String(Math.round(V / 2)), put_volume: String(V - Math.round(V / 2)) }];
      return { ...full, sweep: sweepAggregate(rows, { session, totals, pages: 1 }) };
    };
    const swb = sweepBlock(1.25), swbOver = sweepBlock(0.9), swbVol = sweepBlock(1.25, { volFactor: 0.5 }), swbBig = sweepBlock(2.2);
    {
      const X = sessExpected(swb);
      ok(X.sweep && X.rest > 0 && X.byId.has("stocks:No sector") && X.byId.has("stocks:Technology") && X.byId.has("other:Other ETFs") && X.byId.has("index:Other indices") && X.order[X.order.length - 1] === "rest:market",
        "THE SWEEP WORLD: every stock sector, the ETFs and index roots outside the tables are classes, and the rest of the market is the last pillar");
      ok(!X.tiles.some((t) => /^(SPY|QQQ|XLK|SPXW|GLD)$/.test(t.label) && t.sweep), "and the fund-table names the sweep also read are not counted a second time");
      for (const [w, h] of [[1920, 1080], [1440, 820], [390, 844]]) {
        const { context, page, errors } = await open({ viewport: { width: w, height: h }, coarse: w < 500, funds: { market: swb, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        for (const m of MEASURES) {
          if (m !== "premium") await pick(page, m);
          const f = await page.evaluate(INSPECT_F);
          eq(verifyF(f, swb, m), [], `${w}x${h} SWEEP ${m}: EVERY DOLLAR OF THE FEED'S MARKET TOTAL IS A PILLAR, THE SHARES ADD TO THE WHOLE, AND THE REMAINDER STANDS LAST WITH NO LEAN`);
          if (m === "premium") {
            const fm = await page.evaluate(FMT, [["money", X.drawn], ["money", X.market], ["money", X.rest]]);
            ok(f.note.includes("Every dollar: the classes drawn hold " + fm[0] + " of the market's " + fm[1] + "; the other " + fm[2] + " is in names no class read."), `${w}: the caption accounts for the market in dollars: ${f.note}`);
            const rest = f.hits.find((x) => x.id === "rest:market");
            ok(rest && /feed's own market total less every class read/.test(rest.label) && rest.label.includes("The feed reports this remainder only as a total, with no side."), `${w}: the remainder's pillar says where it comes from and why it has no lean: ${rest && rest.label.slice(0, 200)}`);
            if (w >= 640) {
              ok(/^Most premium: /.test(f.read) && !/Largest class: Not read/.test(f.read) && f.read.endsWith(" " + fm[2] + " (" + Math.round(X.rest / X.market * 100) + "%) is in names no class read."), `${w}: the readout names the largest class and states the remainder once, in its own clause: ${f.read}`);
            } else ok(!/no class read/.test(f.read) && !/Most premium: Not read/.test(f.read), `${w}: the phone line keeps one clause and never leads with the remainder: ${f.read}`);
            const tech = f.hits.find((x) => x.id === "stocks:Technology");
            ok(tech && /6 names/.test(tech.label) && /the feed's screener, swept by premium/.test(tech.label), `${w}: a sector's pillar counts its names and names its source: ${tech && tech.label.slice(0, 200)}`);
          }
          await shot(page, `floor-sweep-${m}-${w}`);
        }
        eq(errors, [], `${w}: no page error in the sweep world`);
        await context.close();
      }
      {
        const XO = sessExpected(swbOver);
        ok(XO.over > 0 && XO.rest === null, "THE OVER WORLD: the classes read add to more than the feed's market total");
        const { context, page } = await open({ funds: { market: swbOver, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        const f = await page.evaluate(INSPECT_F);
        eq(verifyF(f, swbOver, "premium"), [], "WHEN THE CLASSES READ EXCEED THE MARKET TOTAL NO REMAINDER IS DRAWN AND THE SHARES ARE OF THE FLOOR");
        const fm = await page.evaluate(FMT, [["money", XO.over]]);
        ok(f.note.includes("The classes read add to " + fm[0] + " more than the feed's own market total, so no remainder is drawn."), "and the caption says by how much: " + f.note);
        await context.close();
      }
      {
        const stale = { ...full, sweep: sweepAggregate(sweepRows(), { session: "2026-09-28", totals: null, pages: 1 }) };
        const { context, page } = await open({ funds: { market: stale, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        const f = await page.evaluate(INSPECT_F);
        eq(verifyF(f, stale, "premium"), [], "A SWEEP OF ANOTHER SESSION IS NOT DRAWN: the floor shows the fund table alone and says the stocks were not swept");
        ok(!f.tiles.some((t) => t.group === "stocks" || t.id === "rest:market"), "and no stock or remainder pillar stands on it");
        await context.close();
      }
    }

    const REST_WHY = "No remainder can be counted from the feed's volume total.";
    const XB = sessExpected(swbBig);
    const leadOf = (X, m) => X.tiles.filter((t) => t.group !== "rest" && t.value[m] !== null).sort((x, y) => Math.abs(y.value[m]) - Math.abs(x.value[m]) || (x.id < y.id ? -1 : 1))[0];
    const bigChecks = async (page, m) => {
      const f = await page.evaluate(INSPECT_F);
      const bad = [];
      const lead = leadOf(XB, m);
      const stop = f.hits.filter((x) => x.tab === 0);
      if (stop.length !== 1 || stop[0].id !== lead.id) bad.push("the one tab stop is " + stop.map((x) => x.id) + ", the largest class is " + lead.id);
      const rest = f.hits.find((x) => x.id === "rest:market");
      if (!rest || rest.tab === 0) bad.push("the remainder holds the tab stop or has no pillar");
      if (/Not read/.test(f.read)) bad.push("the readout at rest names the remainder as a leader: " + f.read);
      if (f.side && !f.side.hidden && f.side.items[0] === "Not read") bad.push("the remainder is the first row of the side list");
      return bad;
    };
    {
      const bigRest = XB.rest, bigMax = Math.max(...XB.tiles.filter((t) => t.group !== "rest").map((t) => t.prem || 0));
      ok(bigRest > bigMax, "THE BIG-REMAINDER WORLD: the remainder " + Math.round(bigRest) + " is larger than every class " + Math.round(bigMax));
      for (const [w, h] of [[1440, 820], [390, 844]]) {
        const { context, page, errors } = await open({ viewport: { width: w, height: h }, coarse: w < 500, funds: { market: swbBig, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        for (const m of w > 500 ? ["premium", "volume"] : ["premium"]) {
          if (m !== "premium") await pick(page, m);
          eq(await bigChecks(page, m), [], `${w}x${h} ${m}: THE REMAINDER IS NEVER THE LEADER, THE TAB STOP OR THE FIRST SIDE ROW`);
        }
        if (w > 500) {
          await pick(page, "premium");
          const f = await page.evaluate(INSPECT_F);
          ok(/^Most premium: /.test(f.read) && /Largest class: /.test(f.read) && f.read.includes(" is in names no class read."), "the readout names the group, the largest class and the remainder apart: " + f.read);
          await page.focus('.mk-fl-hit[tabindex="0"]');
          await page.keyboard.press("End");
          eq(await page.evaluate(() => document.activeElement.dataset.id), "rest:market", "the remainder stays reachable from the keyboard, last");
        }
        eq(errors, [], `${w}: no page error in the big-remainder world`);
        await context.close();
      }
      {
        const from = 't.group !== "rest" && isNum(valueOf(t, measure))';
        ok(SRC.includes(from), 'mutant "rest-leads" anchors on the served module');
        const r = await open({ patch: { [JS]: [[from, "isNum(valueOf(t, measure))"]] }, funds: { market: swbBig, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        const bad = await bigChecks(r.page, "premium");
        console.log("  planted rest-leads: " + (bad[0] || "NOT CAUGHT").slice(0, 120));
        ok(bad.length > 0, 'THE PLANTED WRONG BUILD "rest-leads: the remainder allowed to lead the readout and the tab stop" FAILS');
        await r.context.close();
      }
    }
    const volChecks = async (page, X, expectNone, mustShow) => {
      const f = await page.evaluate(INSPECT_F);
      const bad = [];
      const rest = f.hits.find((x) => x.id === "rest:market");
      const n = f.tiles.length;
      if (!rest) return ["no remainder pillar"];
      if (expectNone) {
        if (!rest.label.includes(REST_WHY) || /returned no contract count/.test(rest.label)) bad.push("the remainder's sentence does not say why it has no volume: " + rest.label.slice(0, 220));
        const i = f.side.items.indexOf("Not read");
        if (i < 0) { if (mustShow) bad.push("the remainder is not in the side list of " + f.side.items.length + " rows (" + f.side.more + ")"); }
        else if (f.side.vals[i] !== "\u2014" || f.side.valTitles[i] !== REST_WHY || i !== f.side.items.length - 1) bad.push("the remainder's row prints " + f.side.vals[i] + " with title " + f.side.valTitles[i] + " at " + i + " of " + f.side.items.length);
        f.side.vals.forEach((v, k) => { if (v === "\u2014" && !f.side.valTitles[k]) bad.push("a dash with no reason in row " + k); });
        const left = /^\+(\d+) more/.exec(f.side.more);
        if (f.side.items.length + (left ? Number(left[1]) : 0) !== n) bad.push("the side list holds " + f.side.items.length + " and says " + f.side.more + " of " + n + " classes");
        if (!f.volCell || f.volCell.text !== "\u2014" || f.volCell.title !== REST_WHY) bad.push("the tables' volume cell of the remainder is " + JSON.stringify(f.volCell));
      } else {
        const tile = f.tiles.find((t) => t.id === "rest:market");
        if (!tile || tile.v === null || rest.label.includes(REST_WHY)) bad.push("with a feed volume total the remainder keeps a figure and no reason");
        if (!f.volCell || f.volCell.title) bad.push("the volume cell of a remainder with a figure carries a title: " + JSON.stringify(f.volCell));
      }
      return bad;
    };
    {
      const XV = sessExpected(swbVol);
      ok(XV.byId.get("rest:market").value.volume === null && XV.byId.get("rest:market").value.premium > 0, "THE VOLUME-TOTAL WORLD: the feed's volume total is below the classes read, so the remainder has premium and no volume");
      for (const [w, h] of [[1920, 2400], [1440, 820]]) {
        const { context, page, errors } = await open({ viewport: { width: w, height: h }, funds: { market: swbVol, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        await pick(page, "volume");
        eq(await volChecks(page, XV, true, h > 2000), [], `${w}x${h}: UNDER VOLUME THE REMAINDER'S DASH SAYS WHY IN THE READOUT, THE SIDE LIST, THE TABLES AND THE COUNT`);
        const f = await page.evaluate(INSPECT_F);
        eq(f.side.cols, ["Class", "Volume", "Prem. %"], `${w}: the session list's third header`);
        ok(f.side.colTitle === "Share of premium" && !f.side.colCut, `${w}: its title and no truncation`);
        const rows = f.side.items.length;
        const vals = f.side.vals;
        const numeric = XV.tiles.filter((t) => t.value.volume !== null).length;
        ok(vals.slice(Math.min(numeric, rows)).every((v) => v === "\u2014"), "classes with no volume follow the ranked ones as dashes");
        await pick(page, "premium");
        const fp = await page.evaluate(INSPECT_F);
        eq(fp.side.cols[2], "Share", "under Premium the third header is Share");
        eq(errors, [], `${w}: no page error`);
        await context.close();
      }
      {
        const { context, page } = await open({ viewport: { width: 1920, height: 1080 }, funds: { market: swb, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        await pick(page, "volume");
        eq(await volChecks(page, null, false), [], "WITH THE FEED'S VOLUME TOTAL the remainder keeps a figure, no title and no reason");
        await context.close();
      }
      const WHYLINE = 'if (t.sess && t.sess.rest && measure !== "premium") return measure === "volume" ? "No remainder can be counted from the feed\'s volume total." : LEAN_WHY.rest;';
      for (const [name, from, to] of [
        ["no true reason for a remainder's volume", WHYLINE, ""],
        ["no-figure classes dropped from the session list", "ordered.slice(0, rowsR).forEach", "rank.slice(0, rowsR).forEach"],
        ["no reason in the readout", '(x.rest ? " " + whyNull(t, "volume") : "")', '""'],
      ]) {
        ok(SRC.includes(from), "planted build " + name + " anchors on the served module");
        const r = await open({ viewport: { width: 1920, height: 2400 }, patch: { [JS]: [[from, to]] }, funds: { market: swbVol, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        await pick(r.page, "volume");
        const bad = await volChecks(r.page, XV, true, true);
        console.log("  planted " + name + ": " + (bad[0] || "NOT CAUGHT").slice(0, 120));
        ok(bad.length > 0, "THE PLANTED WRONG BUILD " + name + " FAILS THE VOLUME REASON CHECKS");
        await r.context.close();
      }
    }
    const FUNDS_MUTANTS = [
      ["sum-bases: flagged and session premium added", 't.vals = { premium: s.premN ? s.prem : null,', 't.vals = { premium: s.premN ? s.prem + t.prem : null,', {}, "premium"],
      ["one-scale: session values drawn on the flagged scale", "const vMax = vals.length ? Math.max(...vals) : 0;", "const vMax = vals.length ? Math.max(...vals) + (M.flaggedTotal || 0) : 0;", {}, "premium"],
      ["zero-not-dash: a missing figure drawn as zero", "t.vals = { premium: s.premN ? s.prem : null, volume: s.volN ? s.vol : null, lean: s.netN ? s.net : null };", "t.vals = { premium: s.premN ? s.prem : 0, volume: s.volN ? s.vol : 0, lean: s.netN ? s.net : 0 };", { block: nightlyFunds({ drop: L.FLOOR_FUNDS.other.Volatility }) }, "premium"],
      ["fund-dropped-page: one fund missing from the page's table", 'Bonds: ["TLT", "IEF",', 'Bonds: ["TLT",', {}, "premium"],
      ["stale-as-today: an earlier session printed without its label", "previous: Boolean(session) }", "previous: false }", { block: nightlyFunds({ session: "2026-09-28", readAt: "2026-09-28T20:41:00.000Z" }) }, "premium"],
      ["stocks-in-session: the stock row drawn in the session basis", "const ts = list.filter((t) => t.group === g.id && (basis !== \"session\" || t.sess));", "const ts = list.filter((t) => t.group === g.id);", {}, "premium"],
      ["eastern-stamp: the subtitle in Eastern time", 'const read = M.funds.readAt && F.when(M.funds.readAt, Date.now()) ? MID + "read " + F.when(M.funds.readAt, Date.now()) : "";', 'const read = MID + "read " + new Date(M.funds.readAt).toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }) + " ET";', {}, "premium"],
      ["previous-undated: a previous session drawn without its date and read time", 'return (M.funds.previous ? "Previous session" : "Session") + MID + M.funds.session + read;', 'return M.funds.previous ? "Previous session" : "Session" + read;', { block: nightlyFunds({ session: "2026-09-28", readAt: "2026-09-28T20:41:00.000Z" }) }, "premium"],
      ["session-undated: the session's own figures drawn without naming the session", 'return (M.funds.previous ? "Previous session" : "Session") + MID + M.funds.session + read;', 'return (M.funds.previous ? "Previous session" + MID + M.funds.session : "Whole session") + read;', {}, "premium"],
      ["rest-dropped: the part of the market no class read left off the floor", "else if (left > 0) {", "else if (false) {", { block: swb }, "premium"],
      ["over-ignored: classes past the market total drawn as if they fit", "if (left < -0.005 * market) over = -left;", "if (false) over = -left;", { block: swbOver }, "premium"],
      ["etfs-as-index: the ETFs outside the table filed as index roots", 'else if (key === "etfs") t = ensure("other:" + SWEEP_ETFS, "other",', 'else if (key === "etfs") t = ensure("index:" + SWEEP_ETFS, "index",', { block: swb }, "premium"],
      ["rest-leans: the remainder given a level lean", 'lnet: 0, lprem: left, lsided: 0, lN: 0, src: ["total"]', 'lnet: 0, lprem: left, lsided: left, lN: 1, src: ["total"]', { block: swb }, "premium"],
      ["sweep-session-ignored: a sweep of another session drawn", "b.sweep.session === b.session && b.sweep.classes ? b.sweep : null", "b.sweep.classes ? b.sweep : null", { block: { ...full, sweep: sweepAggregate(sweepRows(), { session: "2026-09-28", totals: null, pages: 1 }) } }, "premium"],
    ];
    for (const [name, from, to, extra, measureKey] of FUNDS_MUTANTS) {
      ok(SRC.includes(from), `mutant "${name}" anchors on the served module`);
      const block = extra.block || full;
      let why = null, context = null;
      try {
        const r = await open({ patch: { [JS]: [[from, to]] }, funds: { market: block, live: null, now: NOW }, hash: "#view=floor&basis=session" });
        context = r.context;
        const f = await r.page.evaluate(INSPECT_F);
        why = verifyF(f, block, measureKey)[0] || null;
        if (!why && r.errors.length) why = "the page threw: " + String(r.errors[0]).slice(0, 100);
        if (!why && block.session !== SESSION) why = /^Previous session · \d{4}-\d{2}-\d{2} · read \d{4}-\d{2}-\d{2} \d{2}:\d{2} TRT$/.test(f.sub || "") ? null : "the previous session is not printed with its date and TRT read time: " + f.sub;
        if (!why && block.session === SESSION && !/^Session · 2026-09-29 · read 23:41 TRT$/.test(f.sub || "")) why = "the subtitle does not name the session in TRT: " + f.sub;
        if (!why) {
          const grabbed = await r.page.evaluate(() => ({ bonds: window.FlowsUI.floor.of(document.getElementById("mkFloor")).model().tiles.find((t) => t.id === "other:Bonds").sess.of }));
          if (grabbed.bonds !== 11) why = "the Bonds class holds " + grabbed.bonds + " funds, not 11";
        }
      } catch (e) { why = "threw: " + String(e.message).split("\n")[0]; }
      console.log("  planted " + name + ": " + (why || "NOT CAUGHT").slice(0, 120));
      ok(why !== null, `THE PLANTED WRONG BUILD "${name}" FAILS THE KNOWN-ANSWER CHECKS`);
      if (context) await context.close();
    }
    ok(true, "funds block planted builds done");
    {
      const fb = marketFallback();
      const unavailable = { v: 1, status: "unavailable", why: "not_read" };
      const held = ["SPY", ...L.FLOOR_FUNDS.etf];
      const lacking = L.FLOOR_FUNDS.funds.filter((t) => t !== "SPY");
      const checkFallback = async (page) => {
        const f = await page.evaluate(INSPECT_F);
        const bad = [];
        if (f.basis !== "session") bad.push("the floor opened on " + f.basis);
        for (const t of held) { const tile = f.tiles.find((x) => x.label === t); if (!tile || tile.v === null || !(tile.v > 0)) bad.push(t + " is empty"); }
        for (const t of lacking) { const tile = f.tiles.find((x) => x.label === t); const hit = f.hits.find((x) => tile && x.id === tile.id); if (!tile || tile.v !== null) bad.push(t + ", which the sector row never holds, carries a figure"); else if (!hit || !hit.label.includes(L.FUND_WHY.limited)) bad.push(t + " does not give its reason: " + (hit && hit.label)); }
        if (f.sub !== "Session · 2026-09-29 · read 23:05 TRT") bad.push("the subtitle is " + f.sub);
        if (f.canvas.w < 640) {
          if (!f.readShown || !/^Session · 2026-09-29 · sector funds only\. /.test(f.readShown.text)) bad.push("on a phone the visible line does not name the session and that only sector funds were read: " + (f.readShown && f.readShown.text));
          else if (f.readShown.cut) bad.push("on a phone the visible line is cut");
        } else if (!f.subShown) bad.push("the session label is not visible");
        if (!/Only the sector fund row could be read; each other fund says why\./.test(f.note)) bad.push("the caption does not say only the sector fund row was read: " + f.note);
        const bonds = f.hits.find((x) => x.id === "other:Bonds");
        if (!bonds || !bonds.label.includes(L.FUND_WHY.limited)) bad.push("a class the sector row lacks does not give its reason: " + (bonds && bonds.label));
        if (f.tiles.filter((t) => t.group === "other" || t.group === "index").some((t) => t.v !== null)) bad.push("a class the sector row lacks carries a figure");
        if (f.labels.some((l) => /none flagged/.test(l.text)) || (f.canvas.w >= 640 && !f.labels.some((l) => /none read/.test(l.text)))) bad.push("a row of the session floor with nothing read is labelled " + f.labels.filter((l) => /none/.test(l.text)).map((l) => l.text).join(", "));
        return { f, bad };
      };
      for (const [w, h] of [[1440, 820], [390, 844]]) {
        const { context, page, errors } = await open({ viewport: { width: w, height: h }, coarse: w < 500, funds: { market: unavailable, live: fb, now: NOW } });
        const { f, bad } = await checkFallback(page);
        eq(bad, [], `${w}x${h} THE FILL REFUSED, NO NIGHTLY BLOCK: the Worker's answer from the sector row draws SPY and every sector ETF with the session's own figures, the three index funds that row never holds say why, a phone names the session in a line it shows, and every other class says why`);
        eq(verifyF(f, fb, "premium"), [], `${w}x${h} and every pillar stands at its height on the one session scale`);
        eq(errors, [], `${w}: no page error`);
        await shot(page, `floor-fallback-${w}`);
        await context.close();
      }
      {
        const { context, page } = await open({ alertsStatus: 500, funds: { market: full, live: null, now: NOW } });
        const f = await page.evaluate(INSPECT_F);
        ok(f.basis === "session" && f.sub === "Session · 2026-09-29 · read 23:41 TRT", `THE FLAGGED FEED DOWN, CLOSED MARKET: the session block is drawn and named by its own session: ${f.sub}`);
        await context.close();
      }
      const OPEN_NOW = Date.parse("2026-09-30T15:00:00.000Z");
      const openCheck = async (patch) => {
        const r = await open({ alertsStatus: 500, patch, funds: { market: full, live: null, now: OPEN_NOW } });
        const f = await r.page.evaluate(INSPECT_F);
        await r.context.close();
        return f;
      };
      const g = await openCheck(null);
      ok(g.basis === "session" && /^Previous session · 2026-09-29 · read 2026-09-29 23:41 TRT$/.test(g.sub) && /not today's/.test(g.note), `THE FLAGGED FEED DOWN IN THE OPEN SESSION: yesterday's figures say they are the previous session's: ${g.sub}`);
      const nf = 'const chosen = fundsOn ? chooseFunds(o.funds, session || (typeof o.today === "string" ? o.today : null)) : null;';
      ok(SRC.includes(nf), 'mutant "no-today" anchors on the served module');
      const g2 = await openCheck({ [JS]: [[nf, "const chosen = fundsOn ? chooseFunds(o.funds, session) : null;"]] });
      const caught = /^Previous session/.test(g2.sub) ? null : "yesterday's figures are labelled " + g2.sub;
      console.log("  planted no-today: " + (caught || "NOT CAUGHT"));
      ok(caught !== null, 'THE PLANTED WRONG BUILD "no-today: with no flagged feed, yesterday labelled as the open session" FAILS');
      const nrAnchor = 'const none = M.basis === "session" ? "none read" : "none flagged";';
      ok(SRC.includes(nrAnchor), 'mutant "none-flagged-in-session" anchors on the served module');
      const r4 = await open({ patch: { [JS]: [[nrAnchor, 'const none = "none flagged";']] }, funds: { market: unavailable, live: fb, now: NOW } });
      const c4 = (await checkFallback(r4.page)).bad[0] || null;
      await r4.context.close();
      console.log("  planted none-flagged-in-session: " + (c4 || "NOT CAUGHT"));
      ok(c4 !== null, 'THE PLANTED WRONG BUILD "none-flagged-in-session: an unread row of the session floor called unflagged" FAILS');
      const fbAnchor = 'fallback: Boolean(f.live.fallback), sweep: sweepOf(f.live) });';
      ok(SRC.includes(fbAnchor), 'mutant "fallback-unsaid" anchors on the served module');
      const r3 = await open({ patch: { [JS]: [[fbAnchor, "fallback: false, sweep: sweepOf(f.live) });"]] }, funds: { market: unavailable, live: fb, now: NOW } });
      const c3 = (await checkFallback(r3.page)).bad[0] || null;
      await r3.context.close();
      console.log("  planted fallback-unsaid: " + (c3 || "NOT CAUGHT"));
      ok(c3 !== null, 'THE PLANTED WRONG BUILD "fallback-unsaid: the sector-row answer drawn without saying the rest was not read" FAILS');
      const phAnchor = 'if (W < 640 && M.fundsOn && M.basis === "session" && M.funds) {';
      ok(SRC.includes(phAnchor), 'mutant "phone-unnamed" anchors on the served module');
      const r5 = await open({ viewport: { width: 390, height: 844 }, coarse: true, patch: { [JS]: [[phAnchor, "if (false) {"]] }, funds: { market: unavailable, live: fb, now: NOW } });
      const c5 = (await checkFallback(r5.page)).bad[0] || null;
      await r5.context.close();
      console.log("  planted phone-unnamed: " + (c5 || "NOT CAUGHT"));
      ok(c5 !== null, 'THE PLANTED WRONG BUILD "phone-unnamed: a phone is shown the fund pillars with no session and no caveat in any visible line" FAILS');
    }
    {
      const from = 'let basis = fromHash() || "session";';
      ok(SRC.includes(from), 'mutant "flagged-default" anchors on the served module');
      let why = null, context = null;
      try {
        const r = await open({ patch: { [JS]: [[from, 'let basis = fromHash() || "flagged";']] }, funds: { market: full, live: null, now: NOW } });
        context = r.context;
        const f = await r.page.evaluate(INSPECT_F);
        const empty = [...L.FLOOR_FUNDS.funds, ...L.FLOOR_FUNDS.etf].filter((t) => { const tile = f.tiles.find((x) => x.label === t); return !tile || tile.v === null || !(tile.v > 0); });
        why = f.basis !== "session" ? "the floor opened on the flagged windows" + (empty.length ? ", leaving " + empty.join(", ") + " empty while the block holds their rows" : "") : null;
      } catch (e) { why = "threw: " + String(e.message).split("\n")[0]; }
      console.log("  planted flagged-default: " + (why || "NOT CAUGHT").slice(0, 160));
      ok(why !== null, 'THE PLANTED WRONG BUILD "flagged-default: a fund tile empty while the block holds its row" FAILS');
      if (context) await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`flows-market-floor-render: ${checks} checks passed`);
