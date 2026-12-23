import assert from "node:assert/strict";
import { chromium } from "playwright";
import { DEFS } from "../shared/flows-define.js";
import { share } from "../shared/flows-ask-chance.js";
import { runTools } from "../shared/flows-ask-tools.js";
import * as B from "./lib/bar-world.mjs";
import * as W from "./lib/ask-world.mjs";

const { A } = W, FILE = "flows-bar-views.js", SHEET = "flows-bar-views.css", OUT = process.env.BAR_SHOTS || null;
const recast = (doc) => JSON.parse(B.plain(JSON.stringify(doc))), day = (d) => ({ kind: "day", from: d, to: d, aim: d });
const RAW = W.universe(), CARD = W.card(), CARDX = { ...W.cardX(), term: { eventMove: { sd: 0.071 }, silent: {} } };
const DATA = { universe: RAW, strips: null, quotes: new Map([[A, W.quotes(CARD)]]), alerts: W.alerts({ u: RAW }), relations: (t) => W.relations(t), events: W.events(), ledger: W.ledger(), market: W.market(), breadth: W.breadth(), today: W.TODAY, now: W.NOW, cards: new Map([[A, { card: CARD, cardX: CARDX }], [W.B, { card: W.card(W.B, { S: 88.2, seed: 23 }), cardX: null }], ["SPY", { card: W.card("SPY", { S: 640, seed: 5 }), cardX: null }]]), boards: new Map([["long", W.board("long")], ["short", W.board("short")]]) };
const CALLS = {
  name: { name: "name", ticker: A }, vol: { name: "vol", ticker: A }, smile: { name: "smile", ticker: A }, gamma: { name: "gamma", ticker: A },
  above: { name: "odds", ticker: A, price: 230, dir: "above" }, below: { name: "odds", ticker: A, price: 200, dir: "below" }, between: { name: "odds", ticker: A, range: { lo: 200, hi: 230, unit: "price", out: false } }, outside: { name: "odds", ticker: A, range: { lo: -0.1, hi: 0.1, unit: "pct", out: true } }, touch: { name: "odds", ticker: A, price: 236, touch: true }, where: { name: "odds", ticker: A },
  contract: { name: "contract", ticker: A, right: "C", strike: 230, when: day("2027-01-15") }, move: { name: "move", ticker: A, sessions: 5 }, report: { name: "move", ticker: A, report: true }, compare: { name: "compare", tickers: [A, W.B] }, define: { name: "define", key: "tilt", ticker: A },
  tide: { name: "tide" }, sectors: { name: "sectors", sector: "Technology" }, moved: { name: "sectors", sector: null, by: "chg", order: "high" }, shifts: { name: "moves", k: 1, side: "both" }, flagged: { name: "flagged", ticker: "", right: "both" }, moves: { name: "moves", k: 2, side: "both" }, rank: { name: "rank", column: "iv30", order: "high", sector: null }, board: { name: "board", side: "up" }, reports: { name: "reports", days: 5 }, traded: { name: "reports", days: 5, when: day(W.DAY) }, pair: { name: "pair", tickers: [A, W.B] }, fund: { name: "pair", tickers: [A, "SPY"] }, partners: { name: "relations", ticker: A }, events: { name: "events", ticker: "", days: 5 }, ledger: { name: "ledger" },
};
const VIEW = Object.fromEntries(Object.entries(CALLS).map(([k, c]) => { const v = runTools([c], DATA).views[0]; assert.ok(v, k + " answers"); return [k, recast(v)]; }));
VIEW.live = recast(runTools([CALLS.vol], { ...DATA, strips: W.strips(RAW) }).views[0]);
const ivAt = (d) => VIEW.vol.tenors.find((t) => t.d === d).iv;
VIEW.near = { ...VIEW.vol, rv: (ivAt(30) + ivAt(90)) / 2, model: ivAt(90) };
VIEW.late = { ...VIEW.above, by: ["2026-12-11", "2026-12-14", "2026-12-16", "2026-12-18", "2026-12-24", "2026-12-31", "2027-01-08", VIEW.above.exp, "2027-01-22", "2027-02-19"].map((e, i) => ({ e, p: 0.05 + i * 0.03 })) };
VIEW.sure = { ...VIEW.above, by: VIEW.late.by.slice(2, 8).map((b, i) => ({ ...b, p: [0, 0.007, 0.3, 0.6, 0.993, 1][i] })) };
VIEW.apart = { ...VIEW.pair, points: VIEW.pair.points.map((p) => [p[0], p[1], -1.4 * p[1] + 0.1 * p[2]]), fit: [0, -1.4] };
VIEW.quiet = { ...VIEW.reports, total: 0, days: VIEW.reports.days.map((d) => ({ ...d, n: 0, rows: [] })), later: VIEW.reports.days.flatMap((d) => d.rows.map((r) => [r[0], "2027-01-14", r[1], null])).slice(0, 8) };
VIEW.far = { ...VIEW.flagged, rows: VIEW.flagged.rows.map((r, i) => (i === 1 ? r.map((q, k) => (k === 3 ? "2028-12-15" : q)) : r)) };
const ALL = Object.keys(VIEW), LISTS = ["flagged", "moves", "shifts", "rank", "board", "partners", "ledger"];

function setup({ list, w, h }) {
  const UI = window.FlowsUI, V = UI.barViews, H = UI.h, style = (n, css) => { n.setAttribute("style", css); return n; };
  document.getElementById("pv")?.remove();
  const box = style(H("div", { id: "pv", class: "qb", "data-mode": "answer" }), "position:fixed;inset:0;z-index:9999;overflow:auto;background:#101216;padding:0;margin:0;width:auto;height:auto;max-width:none;max-height:none"), ans = style(H("section", { class: "qb-ans" }), "display:grid;gap:8px;align-items:start;grid-template-columns:repeat(" + Math.max(1, Math.floor(1440 / (w + 8))) + "," + w + "px)");
  box.append(ans); document.body.append(box);
  for (const [k, v] of list) {
    const host = H("div", { class: "qb-vb" }), figs = V.figures(v), card = H("article", { class: "qb-v", "data-k": k, "data-kind": v.kind }, H("h3", null, v.title), figs.length ? H("dl", { class: "qb-vf" }, figs) : null, host);
    style(card, "display:flex;flex-direction:column;width:" + w + "px;box-sizing:border-box;" + (h ? "height:" + h + "px" : ""));
    if (h) style(host, "contain:size;flex:1 1 0;min-height:0;overflow:hidden");
    const cell = H("div", null, card); ans.append(cell);
    V.draw(v, host, {});
    if (!h) { const t = H("div", { class: "pv-t" }); style(t, "width:" + w + "px;height:0;overflow:hidden"); cell.append(t); V.draw(v, t, { table: true }); }
  }
}

function measure() {
  const R = (n) => { const b = n.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, seen = (n) => { const b = n.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  return [...document.querySelectorAll("#pv .qb-v")].map((card) => {
    const host = card.querySelector(".qb-vb"), own = R(card), svgs = [...host.querySelectorAll("svg.lx-svg")], svg = svgs[0], o = svg && R(svg), T = svg ? [...svg.querySelectorAll("text")].filter(seen).map((t) => ({ t: t.textContent, b: R(t) })) : [];
    const cross = []; for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const p = T[i].b, q = T[j].b; if (p[0] < q[2] - 1 && q[0] < p[2] - 1 && p[1] < q[3] - 3 && q[1] < p[3] - 3) cross.push(T[i].t + " / " + T[j].t); }
    const through = [], lines = svg ? [...svg.querySelectorAll("path[stroke]")].filter((p) => p.getAttribute("fill") === "none" && !p.getAttribute("stroke-dasharray") && !p.getAttribute("class") && p.getTotalLength() > 40) : [];
    for (const p of lines) { const m = p.getCTM(), n = Math.ceil(p.getTotalLength() / 3), hit = new Set(); for (let i = 0; i <= n; i++) { const q = p.getPointAtLength((p.getTotalLength() * i) / n), x = q.x * m.a + m.e + o[0], y = q.y * m.d + m.f + o[1]; for (const t of T) if (x > t.b[0] + 1 && x < t.b[2] - 1 && y > t.b[1] + 2 && y < t.b[3] - 3) hit.add(t.t); } through.push(...hit); }
    const names = [...host.querySelectorAll(".qv-rows.is-sec > li > b:first-child")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
    const out = [...card.querySelectorAll("svg text, h3, dt, dd, li, p, a, b, span, small")].filter((e) => { const b = R(e); return seen(e) && !e.closest(".visually-hidden") && (b[0] < own[0] - 1.5 || b[2] > own[2] + 1.5); }).slice(0, 3).map((e) => e.textContent.slice(0, 40));
    const edge = R(host)[2], past = [...host.querySelectorAll(".qv-th > span, .qv-rows > li > *")].filter((e) => { if (!seen(e) || e.closest(".visually-hidden")) return false; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) { if (w.currentNode.parentElement.closest(".visually-hidden")) continue; const r = document.createRange(); r.selectNodeContents(w.currentNode); const b = r.getBoundingClientRect(); if (b.width > 0 && b.right > edge + 0.6) return true; } return false; }).slice(0, 3).map((e) => "past the edge: " + e.textContent.slice(0, 40));
    const cut = [...host.querySelectorAll("li b, li span, li small, dd, dt")].filter((e) => seen(e) && !e.closest(".visually-hidden") && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible" && getComputedStyle(e).textOverflow !== "ellipsis").slice(0, 3).map((e) => e.textContent.slice(0, 40));
    const clip = (p) => { const m = /#([^)"]+)/.exec(p.getAttribute("clip-path") || ""), r = m && document.getElementById(m[1])?.querySelector("rect"); return r ? [Number(r.getAttribute("x")), Number(r.getAttribute("x")) + Number(r.getAttribute("width"))] : null; }, li = [...host.querySelectorAll("ol.qv-rows > li")], hb = R(host), table = card.nextElementSibling && card.nextElementSibling.classList.contains("pv-t") ? card.nextElementSibling.querySelector("table") : null;
    return { k: card.dataset.k, kind: card.dataset.kind, broken: /\b(?:NaN|undefined|null|Infinity)\b|\[object/.test(card.innerText), text: host.innerText.length, w: svg ? svg.clientWidth : 0, cross, through, out: out.concat(past), cut: cut.concat(names), cal: host.querySelectorAll(".qv-cal").length, asks: host.querySelector(".qv-by") ? [...host.querySelectorAll(".qv-by li")].filter(seen).map((n) => n.dataset.on === "1") : null, said: svgs.every((x) => (x.getAttribute("aria-label") || "").length > 12 || x.getAttribute("aria-hidden") === "true" || x.closest("[aria-hidden=true]")), drawn: svgs.length + host.querySelectorAll("li, table, i, b").length,
      figs: [...card.querySelectorAll(".qb-vf > div")].map((d) => ({ label: d.querySelector("dt").textContent, said: d.querySelector("dd b").textContent, tone: d.querySelector("dd b").dataset.tone || null, ask: d.querySelector("dd b").dataset.ask, size: parseFloat(getComputedStyle(d.querySelector("dd b")).fontSize) })),
      labels: svg ? T.map((x) => ({ t: x.t, x: (x.b[0] + x.b[2]) / 2 - o[0], y: (x.b[1] + x.b[3]) / 2 - o[1], left: x.b[0] - o[0] })) : [], asked: svg ? [...svg.querySelectorAll("path.is-asked")].map(clip) : [], rects: svg ? [...svg.querySelectorAll("rect[fill-opacity]")].map((r) => ({ x: Number(r.getAttribute("x")) + Number(r.getAttribute("width")) / 2, y: Number(r.getAttribute("y")), h: Number(r.getAttribute("height")), o: Number(r.getAttribute("fill-opacity")), fill: r.getAttribute("fill") })) : [], holes: svg ? svg.querySelectorAll(".is-null").length : 0, words: host.innerText, strip: [...host.querySelectorAll(".qv-by b")].map((n) => n.textContent), dots: svg ? [...svg.querySelectorAll("circle.qv-at")].map((c) => [Number(c.getAttribute("cx")), Number(c.getAttribute("cy"))]) : [], ends: lines.length ? (lines[0].getAttribute("d").match(/-?\d+(?:\.\d+)?/g) || []).map(Number) : [],
      rows: li.length, room: li.length ? [Math.max(...li.map((n) => R(n)[3])) - hb[3], hb[3] - hb[1]] : null, tones: li.map((n) => { const b = n.querySelector("b[data-tone]"); return b ? b.dataset.tone : null; }), texts: li.map((n) => n.innerText), ways: li.map((n) => { const b = n.querySelector(".qv-z > i"); return b ? b.dataset.tone : null; }),
      table: table ? { rows: table.tBodies[0].rows.length, caption: Boolean(table.caption), heads: [...table.tHead.rows[0].cells].every((c) => c.scope === "col"), bad: /\b(?:NaN|undefined|null)\b/.test(table.textContent), text: card.dataset.k === "far" ? table.textContent : "" } : null };
  });
}

const number = (t) => { const m = /^([+\u2212-]?)\$?([\d,]*\.?\d+)([KMB]?)%?$/.exec(t); return m ? (m[1] === "\u2212" || m[1] === "-" ? -1 : 1) * Number(m[2].replace(/,/g, "")) * ({ K: 1e3, M: 1e6, B: 1e9 }[m[3]] || 1) : null; };
function scaleOf(labels) {
  const low = Math.max(...labels.map((x) => x.y)), P = labels.filter((x) => Math.abs(x.y - low) < 3).map((x) => [x.x, number(x.t)]).filter((p) => p[1] !== null), mx = P.reduce((a, p) => a + p[0], 0) / P.length, mv = P.reduce((a, p) => a + p[1], 0) / P.length, b = P.reduce((a, p) => a + (p[0] - mx) * (p[1] - mv), 0) / P.reduce((a, p) => a + (p[1] - mv) ** 2, 0);
  return (v) => mx + b * (v - mv);
}

function judge(got, { w, h }) {
  const bad = [], t = (c, m) => { if (!c) bad.push(m); }, at = (g) => g.k + " at " + w + (h ? " by " + h : "") + ": ", of = Object.fromEntries(got.map((g) => [g.k, g]));
  for (const g of got) {
    const v = VIEW[g.k];
    t(g.drawn > 0 && g.text > 0 && !g.broken, at(g) + "something is drawn and no word is broken");
    t(!g.out.length && !g.cut.length, at(g) + "NOTHING LEAVES ITS CARD and no figure is cut (" + g.out.concat(g.cut) + ")");
    t(!g.cross.length, at(g) + "NO TWO LABELS OF A PICTURE MEET (" + g.cross.slice(0, 3) + ")");
    t(!g.through.length, at(g) + "NO LINE OF THE DATA RUNS THROUGH A LABEL (" + g.through.slice(0, 3) + ")");
    if (g.asks) t(g.asks.filter(Boolean).length === 1 && g.asks.length <= (w < 480 ? 6 : 9), at(g) + "THE DAY ASKED ABOUT STAYS IN THE ROW OF DAYS (" + g.asks + ")");
    t(g.said, at(g) + "every picture has words for those who cannot see it");
    t(g.figs.length === v.figures.length && g.figs.every((f, i) => f.label === v.figures[i].label && f.ask === (v.figures[i].k || "none") && (f.ask === "none" || Object.hasOwn(DEFS, f.ask) || !Object.hasOwn(DEFS, v.figures[i].k))), at(g) + "each figure is printed with its label and its key");
    const lead = Math.max(0, v.figures.findIndex((f) => f.on));
    t(g.figs.every((f, i) => f.size > 0 && (i === lead || f.size < g.figs[lead].size)), at(g) + "ONE FIGURE LEADS: the one asked about, else the first (" + g.figs.map((f) => f.size) + ")");
    t(g.figs.every((f, i) => { const x = v.figures[i], signed = x.signed && ["pct", "money", "num"].includes(x.unit) && !["from", "netCalls", "netPuts"].includes(x.k); return signed || x.hue === "gamma" ? f.tone !== null || !x.value : f.tone === null; }), at(g) + "only a signed measure wears a hue (" + g.figs.filter((f) => f.tone).map((f) => f.label + " " + f.tone) + ")");
    if (g.table) t(g.table.rows >= 1 && g.table.caption && g.table.heads && !g.table.bad, at(g) + "the same thing stands as a table with a caption and headings");
    if (h && g.rows && LISTS.includes(g.k)) t(g.room[0] <= 1.5 && g.rows >= 3 && (g.rows === v.rows.length || g.rows >= 20 || g.room[1] - g.rows * 46 < 60 + 46 || w > 900), at(g) + "A LIST FITS ITS OWN ROWS: none cut, no room left over (" + g.rows + " of " + v.rows.length + ", " + g.room.map(Math.round) + ")");
  }
  for (const k of ["above", "below", "between", "outside", "contract", "touch"]) if (of[k] && of[k].labels.length) {
    const g = of[k], v = VIEW[k], x = scaleOf(g.labels), clampX = (q) => Math.max(0, Math.min(g.w, q)), m = v.marks, want = k === "above" || k === "contract" || (k === "touch" && v.k > v.spot) ? [[x(v.k), g.w]] : k === "below" || k === "touch" ? [[0, x(v.k)]] : k === "between" ? [[x(m[0]), x(m[1])]] : [[0, x(m[0])], [x(m[1]), g.w]];
    t(g.asked.length === want.length && want.every((p, i) => g.asked[i] && Math.abs(g.asked[i][0] - clampX(p[0])) < 2.5 && Math.abs(g.asked[i][1] - clampX(p[1])) < 2.5), at(g) + "THE PART ASKED ABOUT IS THE PART THAT IS LIT, on the price axis (" + JSON.stringify(g.asked.map((p) => p && p.map(Math.round))) + " for " + JSON.stringify(want.map((p) => p.map((q) => Math.round(clampX(q))))) + ")");
  }
  if (of.gamma) {
    const g = of.gamma, rows = VIEW.gamma.rows.filter((r) => r[1] !== null), whole = g.rects.filter((r) => r.o < 1), big = Math.max(...rows.map((r) => Math.abs(r[1]))), tall = Math.max(...whole.map((r) => r.h));
    t(whole.length === rows.length && rows.every((r, i) => Math.abs(whole[i].h - Math.max(1, (Math.abs(r[1]) / big) * tall)) < 1.2), at(g) + "EACH BAR IS AS TALL AS ITS GAMMA (" + whole.length + " of " + rows.length + ")");
    t(new Set(whole.map((r) => r.fill)).size === new Set(rows.map((r) => Math.sign(r[1]))).size && rows.every((r, i) => (whole[i].fill === whole[rows.findIndex((q) => q[1] > 0)]?.fill) === r[1] > 0), at(g) + "long and short in two hues");
    t(g.holes === VIEW.gamma.rows.length - rows.length, at(g) + "a strike that was not read is a dash, never a bar of nothing (" + g.holes + ")");
  }
  for (const k of ["pair", "fund", "apart"]) if (of[k]) {
    const g = of[k], v = VIEW[k], P = v.points, map = (i, j) => { const lo = P.reduce((a, p, n) => (p[i] < P[a][i] ? n : a), 0), hi = P.reduce((a, p, n) => (p[i] > P[a][i] ? n : a), 0), b = g.dots.length === P.length ? (g.dots[hi][j] - g.dots[lo][j]) / (P[hi][i] - P[lo][i]) : 0; return (q) => (g.dots[lo] ? g.dots[lo][j] + b * (q - P[lo][i]) : NaN); }, x = map(1, 0), y = map(2, 1), off = (g.dots.length === P.length ? P : []).filter((p, i) => Math.abs(x(p[1]) - g.dots[i][0]) > 0.7 || Math.abs(y(p[2]) - g.dots[i][1]) > 0.7).length;
    t(g.dots.length === P.length && off === 0 && x(0.01) > x(0) && y(0.01) < y(0), at(g) + "EVERY SESSION IS A DOT where its two moves put it, one name across and the other up (" + g.dots.length + " of " + P.length + ", " + off + " off)");
    const [x1, y1, x2, y2] = g.ends, back = (q) => (q - x(0)) / (x(1) - x(0)), on = (q, r) => Math.abs(y(v.fit[0] + v.fit[1] * back(q)) - r) < 1.6;
    t(g.ends.length === 4 && on(x1, y1) && on(x2, y2), at(g) + "THE LINE IS THE LINE OF BEST FIT (" + g.ends + ")");
  }
  if (of.sure) { const want = VIEW.sure.by.map((b) => share(b.p)); t(JSON.stringify(of.sure.strip) === JSON.stringify(want) && want[0] === "<1%" && want[5] === ">99%", at(of.sure) + "A CHANCE READS UNDER ITS DATES AS IT DOES IN THE SENTENCE, never 0% and never 100% (" + of.sure.strip + ")"); }
  if (of.traded) { const R = VIEW.traded.days[0].rows.filter((r) => r[2] !== null), said = (q) => (q > 0 ? "+" : q < 0 ? "\u2212" : "") + (100 * Math.abs(q)).toFixed(2) + "%"; t(R.length > 1 && R.every((r) => of.traded.words.includes(said(r[2]))), at(of.traded) + "A REPORT THAT HAS TRADED STANDS WITH ITS MOVE (" + R.map((r) => said(r[2])) + ")"); }
  if (of.quiet) t(!of.quiet.cal && of.quiet.rows === VIEW.quiet.later.length && VIEW.quiet.later.length > 2, at(of.quiet) + "A ROW OF EMPTY DAYS is not drawn over the list that answers (" + of.quiet.cal + ", " + of.quiet.rows + ")");
  if (of.sectors) t(of.sectors.rows === VIEW.sectors.rows.length && VIEW.sectors.rows.every((r, i) => of.sectors.tones[i] === (r[1] > 0 ? "up" : r[1] < 0 ? "down" : of.sectors.tones[i])), at(of.sectors) + "EVERY SECTOR IS LISTED, green above zero and red below");
  if (of.moved) t(of.moved.rows === VIEW.moved.rows.length && of.moved.rows >= 10 && VIEW.moved.rows.every((r, i) => r[4] === 0 || of.moved.ways[i] === (r[4] > 0 ? "up" : "down")), at(of.moved) + "SECTORS RANKED BY PRICE CARRY BARS OF PRICE (" + of.moved.ways + ")");
  if (of.moved) t(VIEW.moved.rows.every((r, i) => of.moved.texts[i].includes((r[4] > 0 ? "+" : r[4] < 0 ? "\u2212" : "") + (100 * Math.abs(r[4])).toFixed(2) + "%")), at(of.moved) + "AT EVERY WIDTH A ROW PRINTS THE FIGURE IT IS RANKED BY (" + of.moved.texts[0].replace(/\s+/g, " ") + ")");
  if (of.tide) { const v = VIEW.tide, e = v.points[v.points.length - 1], ends = of.tide.labels.filter((x) => /^(?:Calls|Puts|Net) /.test(x.t)); t(ends.length === 3 && Math.abs(number(ends.find((x) => x.t.startsWith("Net ")).t.slice(4)) - e[1]) <= Math.abs(e[1]) * 0.006, at(of.tide) + "THE TIDE IS THE GAP between its two lines, named at its end (" + ends.map((x) => x.t) + ")"); }
  if (of.far) t(/ Dec 2028\b/.test(of.far.texts[1].replace(/\s+/g, " ")) && !/\b20\d\d\b/.test(of.far.texts[0].replace(/\s+/g, " ").replace(/^\S+ \S+/, "")) && (!of.far.table || of.far.table.text.includes("Dec 15 2028")), at(of.far) + "A CONTRACT THAT EXPIRES BEYOND ELEVEN MONTHS CARRIES ITS YEAR, a near one does not (" + of.far.texts.slice(0, 2).map((x) => x.replace(/\s+/g, " ")) + ")");
  if (of.live) t(of.live.figs.some((f) => /^30-day implied, \d\d:\d\d TRT$/.test(f.label)), at(of.live) + "a live volatility stands beside the close with its time");
  if (of.move) { const R = VIEW.move.rows; t(R.every((r) => of.move.labels.some((x) => x.t === "\u00b1" + (100 * r[1]).toFixed(1) + "%")) || w < 420, at(of.move) + "each horizon is named with its move (" + of.move.labels.map((x) => x.t) + ")"); }
  return bad;
}

const TALL = { w: 660, h: 540, page: { width: 2560, height: 1440 } };
const SIZES = [{ w: 495 }, { w: 745 }, { w: 990 }, { w: 374 }, { w: 495, h: 420 }, { w: 374, h: 380 }, TALL];
async function run(browser, { patch = {}, sizes = SIZES, keys = ALL } = {}) {
  const S = await B.serve({ patch }), bad = [];
  try {
    const { page, errors, close } = await B.open(browser, S, { width: 1440, height: 900 });
    await page.evaluate(async () => {
      const UI = window.FlowsUI;
      await UI.defer("bar"); await UI.defer("bar-ask");
      const css = [...new Set([...document.querySelectorAll("i[data-css]")].flatMap((n) => n.dataset.css.split(" ")).filter((x) => /flows-bar/.test(x)))];
      await Promise.all(css.map((href) => (document.querySelector('link[href="' + href + '"]') ? null : new Promise((ok) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.onload = l.onerror = ok; document.head.append(l); }))));
      await document.fonts.ready;
    });
    await page.waitForTimeout(500);
    for (const size of sizes) {
      const list = keys.filter((k) => !size.h || LISTS.includes(k)).map((k) => [k, VIEW[k]]);
      if (!list.length) continue;
      if (size.page) await page.setViewportSize(size.page);
      await page.evaluate(setup, { list, w: size.w, h: size.h || 0 });
      await page.waitForTimeout(260);
      bad.push(...judge(await page.evaluate(measure), size));
      if (OUT && !Object.keys(patch).length) await page.locator("#pv .qb-ans").screenshot({ path: OUT + "/views-" + size.w + (size.h ? "x" + size.h : "") + ".png" }).catch(() => {});
    }
    if (errors.length) bad.push("the page threw: " + errors[0]);
    await close();
  } finally { await S.close(); }
  return bad;
}

const PLANTS = [
  ["the wrong side of the price lit", FILE, [["return under ? [[lo, k]] : [[k, hi]];", "return under ? [[k, hi]] : [[lo, k]];"]], { sizes: [{ w: 495 }], keys: ["above", "below"] }],
  ["bars all of one height", FILE, [["const a = y(Math.max(0, q)), b = y(Math.min(0, q));", "const a = y(Math.max(0, Math.sign(q) * big)), b = y(Math.min(0, Math.sign(q) * big));"]], { sizes: [{ w: 495 }], keys: ["gamma"] }],
  ["a strike that was not read drawn as nothing", FILE, [["class: \"is-null\" }, svg); return; }", "}, svg); return; }"]], { sizes: [{ w: 495 }], keys: ["gamma"] }],
  ["labels set where they fall", FILE, [["let r = rows.findIndex((q) => q.every((b) => Math.abs(b[0] - cx) > b[1] + half + 6));", "let r = 0; if (!rows.length) r = -1;"]], { sizes: [{ w: 374 }], keys: ["contract", "gamma", "smile"] }],
  ["the axis laid over the picture", FILE, [["text(svg, end ? x1 + 8 : x0 - 8, y(k.q) + 3.8, k.t, \"lx-tx-3 is-ax\", end ? \"start\" : \"end\");", "text(svg, end ? x1 - 2 : x0 + 2, y(k.q) + 3.8, k.t, \"lx-tx-3 is-ax\", end ? \"end\" : \"start\");"]], { sizes: [{ w: 495 }], keys: ["tide", "vol", "smile", "compare", "move"] }],
  ["the two references named on top of the curve", FILE, [["text(svg, lead + 18, 11.8, t, \"lx-tx-2\");", "text(svg, x30 + 11, y(r.v) + 3.8, t, \"lx-tx-2\");"]], { sizes: [{ w: 495 }], keys: ["near"] }],
  ["the first horizon leads whatever was asked", FILE, [["lead = skip < 0 && i === Math.max(kept[0].i, all.findIndex((q) => q.on))", "lead = i === 0"]], { sizes: [{ w: 495 }], keys: ["move"] }],
  ["one name's moves on the other's axis", FILE, [["cx: fx(x(p[1])), cy: fx(y(p[2]))", "cx: fx(x(p[2])), cy: fx(y(p[1]))"]], { sizes: [{ w: 495 }], keys: ["pair"] }],
  ["a line of another slope", FILE, [["x(hi), y(c + m * hi))", "x(hi), y(c + 0.5 * m * hi))"]], { sizes: [{ w: 495 }], keys: ["pair"] }],
  ["a name's label under its own line", FILE, [["text(svg, m < 0 ? w - 12 : left + 6, top + 9, a + \", daily move\", \"lx-tx-3\", m < 0 ? \"end\" : null);", "text(svg, left + 6, top + 9, a + \", daily move\", \"lx-tx-3\");"]], { sizes: [{ w: 495 }], keys: ["apart"] }],
  ["a day of reports with no moves", FILE, [["alone && moved ? went(r) : null", "null"]], { sizes: [{ w: 495 }], keys: ["traded"] }],
  ["five empty days above the answer", FILE, [["const grid = days.some((d) => d.n > 0) ||", "const grid = days.length > 0 ||"]], { sizes: [{ w: 374 }], keys: ["quiet"] }],
  ["a chance printed as never", FILE, [["p < 0.01 ? \"<1%\" : p > 0.99 ? \">99%\" : F.pct(p, 0)", "F.pct(p, 0)"]], { sizes: [{ w: 495 }], keys: ["sure"] }],
  ["the first six days whatever was asked", FILE, [["near = window9(all, on, 6);", "near = all.slice(0, 6);"]], { sizes: [{ w: 374 }], keys: ["late"] }],
  ["a column narrower than its own heading", SHEET, [["54px 30px 54px; gap: 0 5px; }", "54px 30px 46px; gap: 0 5px; }"]], { sizes: [{ w: 374 }], keys: ["sectors"] }],
  ["a wide screen's rows counted at a laptop's height", FILE, [["(parseFloat(getComputedStyle(host).getPropertyValue(\"--qv-h\")) || 24)", "24"]], { sizes: [TALL], keys: ["shifts"] }],
  ["a ranking by price whose figure a phone drops", FILE, [["F.pct(r[4], 2, true)) : h(\"b\", { class: \"qv-n\", \"data-ask\": \"sectorNet\"", "\"\") : h(\"b\", { class: \"qv-n\", \"data-ask\": \"sectorNet\""]], { sizes: [{ w: 374 }], keys: ["moved"] }],
  ["a sector ranked by price with bars of its options", FILE, [["(moved ? r[4] : funds ? r[3] : r[1])", "(funds ? r[3] : r[1])"]], { sizes: [{ w: 745 }], keys: ["moved"] }],
  ["every row the view holds, room or not", FILE, [["return clamp(Math.floor((host.clientHeight - beside) / (parseFloat(getComputedStyle(host).getPropertyValue(\"--qv-h\")) || 24)), 3,", "return clamp(99, 3,"]], { sizes: [{ w: 495, h: 420 }], keys: ["moves", "rank", "flagged"] }],
  ["calls and puts in green and red figures", FILE, [["const FLAT = new Set([\"from\", \"netCalls\", \"netPuts\"]);", "const FLAT = new Set();"]], { sizes: [{ w: 495 }], keys: ["tide"] }],
  ["a contract two years out dated as if it were next month's", FILE, [["return far ? (whole", "return false ? (whole"]], { sizes: [{ w: 745 }], keys: ["far"] }],
  ["two figures of one size", SHEET, [[".qb-vf .is-lead dd b {", ".qb-vf .is-none dd b {"]], { sizes: [{ w: 495 }], keys: ["name", "vol"] }],
];

const browser = await B.browserFor();
try {
  assert.equal(typeof chromium.launch, "function");
  const bad = await run(browser);
  if (process.env.LIST) console.log(bad.join("\n"));
  assert.deepEqual(bad, [], "THE INSTRUMENTS OF AN ANSWER, at seven sizes");
  for (const [what, file, transforms, o] of PLANTS) {
    const got = await run(browser, { ...o, patch: { [file]: transforms } });
    if (process.env.LIST) console.log("  " + what + " -> " + (got[0] || "NOT CAUGHT").slice(0, 170));
    assert.ok(got.length > 0, "PLANTED: " + what + " must fail");
  }
  console.log("\u2713 flows-bar-views-render: " + ALL.length + " instruments at " + SIZES.length + " sizes, each as a picture and as a table; " + PLANTS.length + " planted wrong builds fail");
} finally { await browser.close(); }
