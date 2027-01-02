(function () {
  "use strict";

  const UI = window.FlowsUI;
  const { h, s, clamp, DASH } = UI;
  const SERIES = [["up", "Upside"], ["down", "Downside"], ["vol", "Volatility"]];
  const ZONES = { up: "Upside amplification", down: "Downside amplification", volatile: "Volatility expansion", dampen: "Dampening" };
  const MODES = { "point-in-time": "Point-in-time capture", "historical-reconstruction": "Historical reconstruction", "historical-export": "Historical export" };
  const SHOCK = { normal: "Normal", thin: "Thin", ensemble: "Ensemble", short: "Short gamma", long: "Long gamma" };
  const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const F = UI.F;
  const price = (n) => Number.isFinite(n) ? "$" + F.px(n, 2) : DASH;
  const count = (n) => F.int(n);
  const ratio = (n) => Number.isFinite(n) ? F.px(n, 3) + "×" : DASH;
  const percent = (n, dp = 1) => F.pct(n, dp);
  const midpoint = (rows, spot) => rows.reduce((best, row, i) => Math.abs(row.price - spot) < Math.abs(rows[best].price - spot) ? i : best, 0);
  const drawLine = (svg, x1, x2, y1, y2, cls) => s("line", { x1, x2, y1, y2, class: cls }, svg);
  const drawText = (svg, text, x, y, align) => s("text", { x, y, "text-anchor": align || "start", text }, svg);
  const path = (items, x, y) => items.map((item, index) => (index ? "L" : "M") + UI.chart.fx1(x(item, index)) + " " + UI.chart.fx1(y(item, index))).join(" ");
  const LABEL_PX = 6.6, LEFT_MIN = 46, LEFT_PAD = 12;
  const holder = document.querySelector('i[data-defer="response"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href) { done(false); return; }
    if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });

  function chart(svg, width, history, result, index, shown) {
    const rows = result.rows, zones = result.zones;
    const values = history.map((bar) => bar.price).concat(rows.map((row) => row.price), zones.flatMap((z) => [z.low, z.high]));
    const lower = Math.min(...values), upper = Math.max(...values), pad = Math.max((upper - lower) * .06, lower * .0008);
    const lo = lower - pad, hi = upper + pad;
    const widest = Math.max(F.px(lo, 2).length, F.px(hi, 2).length);
    const height = 284, left = Math.max(LEFT_MIN, Math.ceil(LEFT_PAD + widest * LABEL_PX)), right = width - 12, top = 23, bottom = height - 27;
    const split = rows.length ? left + (right - left) * (width < 480 ? .54 : .64) : right;
    const y = (p) => top + (hi - p) / (hi - lo) * (bottom - top);
    const clocks = history.map((bar) => Date.parse(bar.timestamp)), first = clocks[0], span = clocks[clocks.length - 1] - first;
    const historyX = (_, i) => left + (split - left) * (span > 0 ? (clocks[i] - first) / span : i / (history.length - 1));
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.replaceChildren();
    const lineLayer = s("g", {}, svg);
    drawText(lineLayer, "Recorded price · USD", left, 13);
    const barSteps = width < 400 ? [0, 1] : [0, .5, 1];
    for (const a of barSteps) {
      const i = Math.round((history.length - 1) * a);
      drawText(lineLayer, history[i].time, historyX(null, i), height - 9, a === 0 ? "start" : a === 1 ? "end" : "middle");
    }
    for (let i = 0; i < 5; i++) {
      const p = lo + (hi - lo) * i / 4, yy = y(p);
      drawLine(lineLayer, left, right, yy, yy, "ft-r-grid");
      drawText(lineLayer, F.px(p, 2), left - 6, yy + 4, "end");
    }
    s("path", { d: path(history, historyX, (item) => y(item.price)), class: "ft-r-history" }, svg);
    if (!rows.length) return null;
    const axisLeft = split + 7, center = (axisLeft + right) / 2;
    const deviation = Math.max(.001, ...rows.flatMap((row) => SERIES.map(([key]) => Math.abs(row[key] - 1))));
    const responseX = (value) => center + (value - 1) / deviation * (right - axisLeft) * .45;
    for (const zone of zones) s("rect", { x: axisLeft, width: right - axisLeft, y: y(zone.high), height: y(zone.low) - y(zone.high), class: "ft-r-zone", "data-kind": zone.kind }, svg);
    drawLine(svg, split, split, top, bottom, "ft-r-grid");
    drawLine(svg, center, center, top, bottom, "ft-r-baseline");
    drawText(svg, width < 425 ? "Response" : "Scenario response", axisLeft, 13);
    drawText(svg, "1.00×", center, height - 9, "middle");
    if (width >= 480) {
      drawText(svg, ratio(1 - deviation), axisLeft, height - 9);
      drawText(svg, ratio(1 + deviation), right, height - 9, "end");
    } else drawText(svg, "±" + percent(deviation, 2), right, 13, "end");
    for (const [key] of SERIES) if (shown.has(key)) s("path", { d: path(rows, (r) => responseX(r[key]), (r) => y(r.price)), class: "ft-r-trace", "data-series": key }, svg);
    const guide = drawLine(svg, left, right, y(rows[index].price), y(rows[index].price), "ft-r-guide");
    return { guide, height, top, bottom, left: axisLeft, right, lo, hi, y };
  }

  const CONVENTION = "on the feed's convention (dealers long calls, short puts)";
  function profileOf(card) {
    const lv = card && card.panels && card.panels.levels;
    const z = lv && lv.status === "ok" && lv.zeroGamma ? lv.zeroGamma : null;
    const pr = z && z.profile && Array.isArray(z.profile.x) && Array.isArray(z.profile.g) ? z.profile : null;
    if (!pr) return null;
    const pts = [];
    for (let i = 0; i < pr.x.length; i++) { const x = +pr.x[i], g = +pr.g[i]; if (Number.isFinite(x) && x > 0 && Number.isFinite(g)) pts.push([x, g]); }
    if (pts.length < 5) return null;
    pts.sort((a, b) => a[0] - b[0]);
    const spot = Number.isFinite(+lv.spot) && +lv.spot > 0 ? +lv.spot : null;
    const flip = Number.isFinite(+z.px) && +z.px > 0 ? +z.px : null;
    return { pts, spot, flip, asOf: typeof lv.asOf === "string" ? lv.asOf.slice(0, 10) : card.sessionDate || null };
  }
  function closesOf(card, n) {
    const c = card && card.panels && card.panels.context;
    const rows = c && Array.isArray(c.candles) ? c.candles : [];
    const keys = c && Array.isArray(c.candleKeys) ? c.candleKeys : ["date", "open", "high", "low", "close", "volume"];
    const di = keys.indexOf("date"), ci = keys.indexOf("close"), vi = keys.indexOf("volume");
    return rows.filter((r) => Array.isArray(r) && /^\d{4}-\d{2}-\d{2}$/.test(r[di]) && Number.isFinite(+r[ci]) && +r[ci] > 0)
      .map((r) => ({ d: r[di], c: +r[ci], v: vi >= 0 && Number.isFinite(+r[vi]) && +r[vi] > 0 ? +r[vi] : null })).slice(-n);
  }
  function gAt(pts, x) {
    if (!(x >= pts[0][0] && x <= pts[pts.length - 1][0])) return null;
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, g0] = pts[i - 1], [x1, g1] = pts[i]; return x1 > x0 ? g0 + (g1 - g0) * (x - x0) / (x1 - x0) : g1; }
    return pts[pts.length - 1][1];
  }
  function runsOf(pts) {
    const out = [];
    const sg = (g) => (g < 0 ? -1 : g > 0 ? 1 : 0);
    let cur = { sign: sg(pts[0][1]), lo: pts[0][0], open: true };
    for (let i = 1; i < pts.length; i++) {
      const a = sg(pts[i - 1][1]), b = sg(pts[i][1]);
      if (a === b) continue;
      const [x0, g0] = pts[i - 1], [x1, g1] = pts[i];
      const x = g1 !== g0 ? x0 + (0 - g0) * (x1 - x0) / (g1 - g0) : (x0 + x1) / 2;
      out.push({ ...cur, hi: x, shut: false });
      cur = { sign: b, lo: x, open: false };
    }
    out.push({ ...cur, hi: pts[pts.length - 1][0], shut: true });
    return out.filter((r) => r.sign !== 0 && r.hi > r.lo);
  }
  function niceStep(span, n) {
    const raw = span / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag;
  }
  const fx = (v) => UI.chart.fx1(v);
  function siteView(card, ticker) {
    const pr = profileOf(card);
    const el = h("div", { class: "ft-r-site" });
    if (!pr) return { el, has: false, key: "", repaint() {} };
    const hist = closesOf(card, 15);
    const vols = closesOf(card, 20).filter((r) => r.v !== null).map((r) => r.c * r.v);
    const adv = vols.length >= 5 ? vols.reduce((a, b) => a + b, 0) / vols.length : null;
    const svg = s("svg", { class: "ft-r-site-svg", role: "img", tabindex: "0", "aria-label": ticker + " dealer gamma by price beside the last " + hist.length + " closes" });
    const plotEl = h("div", { class: "ft-r-site-plot" }, svg);
    const read = h("p", { class: "ft-r-site-read", "aria-live": "polite" });
    const facts = h("ul", { class: "ft-r-site-facts" });
    const spot = pr.spot, gs = spot === null ? null : gAt(pr.pts, spot);
    const line = (txt) => facts.append(h("li", null, txt));
    if (gs !== null) line("At " + price(spot) + " the book is " + (gs < 0 ? "short gamma: hedges trade with the move" : "long gamma: hedges trade against the move") + ", about " + F.money(Math.abs(gs)) + " of stock for each 1% move.");
    if (gs !== null && adv !== null) line("That is " + F.pct(Math.abs(gs) / adv, 2) + " of a typical day's dollar volume (" + F.money(adv) + ", 20-session mean).");
    if (pr.flip !== null && spot !== null) line("The flip, where the book changes sign, is at " + price(pr.flip) + ", " + F.pct(pr.flip / spot - 1, 1, true) + " from spot.");
    const runs = runsOf(pr.pts);
    const said = (r) => (r.open && r.shut ? "across the whole grid, " + price(r.lo) + " to " + price(r.hi) : r.open ? "below " + price(r.hi) : r.shut ? "above " + price(r.lo) : "from " + price(r.lo) + " to " + price(r.hi));
    const shortRuns = runs.filter((r) => r.sign < 0).map(said), longRuns = runs.filter((r) => r.sign > 0).map(said);
    if (shortRuns.length) line("Short gamma " + shortRuns.join(" and ") + (longRuns.length ? "; long gamma " + longRuns.join(" and ") : "") + ".");
    else if (longRuns.length) line("Long gamma " + longRuns.join(" and ") + ".");
    const note = h("p", { class: "ft-r-evidence" }, "Dealer gamma by price from the stored chain of " + (pr.asOf ? F.day(pr.asOf) : DASH) + ", " + CONVENTION + ", from open interest and fitted volatility. It says how hedges respond to price, not where price goes.");
    el.append(h("div", { class: "ft-r-site-grid" }, plotEl, h("aside", { class: "ft-r-site-side" }, facts, read)), note);
    let geo = null;
    function draw() {
      const W = Math.max(300, Math.floor(plotEl.clientWidth || 600)), H = Math.max(240, Math.min(420, Math.floor(plotEl.clientHeight || 320)));
      const top = 18, bottom = H - 26, left = 8, axis = 58, right = W - axis;
      const split = left + (right - left) * 0.46, g0x = split + 14;
      const xs = pr.pts.map((q) => q[0]);
      const lo = xs[0], hi = xs[xs.length - 1];
      const y = (v) => top + (hi - v) / (hi - lo) * (bottom - top);
      const gmax = Math.max(...pr.pts.map((q) => Math.abs(q[1]))) || 1;
      const mid = (g0x + right - 6) / 2, half = (right - 6 - g0x) / 2;
      const gx = (g) => mid + g / gmax * half;
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      svg.setAttribute("width", W);
      svg.setAttribute("height", H);
      svg.replaceChildren();
      const id = "frs" + Math.random().toString(36).slice(2, 8);
      const defs = s("defs", null, svg);
      const clip = s("clipPath", { id: id + "c" }, defs); s("rect", { x: left, y: top, width: split - left, height: bottom - top }, clip);
      const cp = s("clipPath", { id: id + "p" }, defs); s("rect", { x: mid, y: top, width: right - mid, height: bottom - top }, cp);
      const cn = s("clipPath", { id: id + "n" }, defs); s("rect", { x: g0x, y: top, width: mid - g0x, height: bottom - top }, cn);
      for (const r of runs) s("rect", { x: left, y: y(Math.min(hi, r.hi)), width: right - left, height: Math.max(0, y(Math.max(lo, r.lo)) - y(Math.min(hi, r.hi))), class: r.sign < 0 ? "ft-r-zs" : "ft-r-zl" }, svg);
      const step = niceStep(hi - lo, Math.max(3, Math.floor((bottom - top) / 46)));
      const ys = spot !== null && spot >= lo && spot <= hi ? y(spot) : null;
      for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
        s("line", { x1: left, x2: right, y1: y(v), y2: y(v), class: "ft-r-grid" }, svg);
        if (ys === null || Math.abs(y(v) - ys) >= 13) s("text", { x: right + 6, y: y(v) + 4, class: "ft-r-ax", text: F.px(v, 2) }, svg);
      }
      s("line", { x1: right + 0.5, x2: right + 0.5, y1: top, y2: bottom, class: "ft-r-grid" }, svg);
      s("line", { x1: left, x2: W, y1: bottom + 0.5, y2: bottom + 0.5, class: "ft-r-grid" }, svg);
      s("line", { x1: mid, x2: mid, y1: top, y2: bottom, class: "ft-r-zero" }, svg);
      const curve = pr.pts.map((q) => [gx(q[1]), y(q[0])]);
      const area = "M" + mid + "," + y(pr.pts[0][0]) + curve.map((q) => "L" + fx(q[0]) + "," + fx(q[1])).join("") + "L" + mid + "," + y(pr.pts[pr.pts.length - 1][0]) + "Z";
      s("path", { d: area, class: "ft-r-gl", "clip-path": "url(#" + id + "p)" }, svg);
      s("path", { d: area, class: "ft-r-gs", "clip-path": "url(#" + id + "n)" }, svg);
      s("polyline", { points: curve.map((q) => fx(q[0]) + "," + fx(q[1])).join(" "), class: "ft-r-gc" }, svg);
      if (hist.length > 1) {
        const hx = (i) => left + 4 + (split - left - 8) * i / (hist.length - 1);
        s("polyline", { points: hist.map((r, i) => fx(hx(i)) + "," + fx(y(r.c))).join(" "), class: "ft-r-history", "clip-path": "url(#" + id + "c)" }, svg);
        s("text", { x: hx(0), y: H - 8, class: "ft-r-ax", text: F.day(hist[0].d) }, svg);
        s("text", { x: hx(hist.length - 1), y: H - 8, "text-anchor": "end", class: "ft-r-ax", text: F.day(hist[hist.length - 1].d) }, svg);
      }
      s("text", { x: g0x, y: H - 8, class: "ft-r-ax", text: F.money(-gmax, true) }, svg);
      s("text", { x: right - 6, y: H - 8, "text-anchor": "end", class: "ft-r-ax", text: F.money(gmax, true) }, svg);
      s("text", { x: mid, y: 12, "text-anchor": "middle", class: "ft-r-ax ft-r-cap", text: "Dealer gamma per 1% move" }, svg);
      s("text", { x: left, y: 12, class: "ft-r-ax ft-r-cap", text: "Last " + hist.length + " closes" }, svg);
      if (pr.flip !== null && pr.flip >= lo && pr.flip <= hi) {
        s("line", { x1: left, x2: right, y1: y(pr.flip), y2: y(pr.flip), class: "ft-r-flip" }, svg);
        s("text", { x: g0x + 2, y: y(pr.flip) - 4, class: "ft-r-ax ft-r-flip-t", text: "Flip " + F.px(pr.flip, 2) }, svg);
      }
      if (spot !== null && spot >= lo && spot <= hi) {
        s("line", { x1: left, x2: right, y1: y(spot), y2: y(spot), class: "ft-r-spot-l" }, svg);
        const g = s("g", { class: "ft-r-tag", transform: "translate(0," + fx(y(spot)) + ")" }, svg);
        s("rect", { x: right + 1, y: -8, width: axis - 2, height: 16, rx: 2 }, g);
        s("text", { x: right + 6, y: 4, text: F.px(spot, 2) }, g);
      }
      const ch = s("line", { x1: left, x2: right, y1: 0, y2: 0, class: "ft-r-cross", visibility: "hidden" }, svg);
      const ct = s("g", { class: "ft-r-tag ft-r-ctag", visibility: "hidden" }, svg);
      s("rect", { x: right + 1, y: -8, width: axis - 2, height: 16, rx: 2 }, ct);
      s("text", { x: right + 6, y: 4 }, ct);
      geo = { top, bottom, lo, hi, y, ch, ct, step: (hi - lo) / 80 };
    }
    function at(v) {
      if (!geo) return;
      if (v === null || !(v >= geo.lo && v <= geo.hi)) { geo.ch.setAttribute("visibility", "hidden"); geo.ct.setAttribute("visibility", "hidden"); read.textContent = ""; geo.cur = null; return; }
      geo.cur = v;
      const yy = geo.y(v), g = gAt(pr.pts, v);
      geo.ch.setAttribute("y1", yy); geo.ch.setAttribute("y2", yy); geo.ch.setAttribute("visibility", "visible");
      geo.ct.setAttribute("transform", "translate(0," + fx(yy) + ")"); geo.ct.lastChild.textContent = F.px(v, 2); geo.ct.setAttribute("visibility", "visible");
      read.textContent = g === null ? "" : "At " + price(v) + ": " + (g < 0 ? "short gamma, hedges trade with the move" : "long gamma, hedges trade against the move") + ", " + F.money(Math.abs(g)) + " per 1% move" + (spot ? ", " + F.pct(v / spot - 1, 1, true) + " from spot" : "") + ".";
    }
    svg.addEventListener("pointermove", (e) => {
      if (!geo) return;
      const m = svg.getScreenCTM();
      if (!m) return;
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      at(pt.y >= geo.top && pt.y <= geo.bottom ? geo.hi - (pt.y - geo.top) / (geo.bottom - geo.top) * (geo.hi - geo.lo) : null);
    });
    svg.addEventListener("pointerleave", () => at(null));
    svg.addEventListener("keydown", (e) => {
      if (!geo || (e.key !== "ArrowUp" && e.key !== "ArrowDown" && e.key !== "Escape")) return;
      e.preventDefault();
      if (e.key === "Escape") { at(null); return; }
      const base = geo.cur === null || geo.cur === undefined ? (spot || (geo.lo + geo.hi) / 2) : geo.cur;
      at(Math.min(geo.hi, Math.max(geo.lo, base + (e.key === "ArrowUp" ? 1 : -1) * geo.step * (e.shiftKey ? 10 : 1))));
    });
    return { el, has: true, key: JSON.stringify([pr, hist, adv]), repaint() { if (!el.hidden && plotEl.clientWidth > 0) draw(); } };
  }

  function mount(host, { ticker, card }) {
    let model = null, result = null, revision = 0, selected = 0, drawing = null, resize = null, timer = null;
    const cache = new Map(), shown = new Set(SERIES.map(([key]) => key));
    const file = h("input", { type: "file", accept: ".json,application/json", hidden: true });
    const choose = h("button", { type: "button", class: "ft-gbtn", onclick: () => file.click() }, "Load snapshot");
    const save = h("button", { type: "button", class: "ft-gbtn", disabled: true }, "Export CSV");
    const build = (c) => UI.lux && window.FlowsUI.luxSheets ? window.FlowsUI.luxSheets.gamma(c || null, ticker) : siteView(c || null, ticker);
    const lead = (has) => has ? "Dealer hedging by price for " + ticker + " from stored positioning. A recorded snapshot adds the full response model." : "Use a recorded market-data snapshot for " + ticker + ".";
    let site = build(card);
    const source = h("p", { class: "ft-r-source" }, lead(site.has));
    const status = h("p", { class: "ft-r-status", role: "status", hidden: true });
    const empty = h("div", { class: "ft-r-empty" }, h("b", null, "Awaiting market-data snapshot"), h("p", null, "An authorized JSON recording stays in this browser."),
      h("details", { class: "ft-r-method" }, h("summary", null, "Snapshot format"), h("p", null,
        "Use a normalized schema version 1 recording for this ticker. Include the source, capture mode, as-of timestamp, and completed price bars. Model responses also require timestamps, option chain and print coverage, underlying volume, and the exchange session close.")));
    const controls = h("div", { class: "ft-r-controls", hidden: true });
    const select = (label) => {
      const n = h("select", { "aria-label": label, onchange: evaluate });
      controls.append(h("label", null, h("span", null, label), n));
      return n;
    };
    const horizon = select("Horizon"), liquidity = select("Liquidity"), inventory = select("Dealer inventory");
    const svg = s("svg", { role: "img", "aria-label": ticker + " recorded prices and conditional response by starting price" });
    const legend = h("div", { class: "ft-r-legend", role: "group", "aria-label": "Response traces" }, SERIES.map(([key, label]) =>
      h("button", { type: "button", "data-series": key, "aria-pressed": "true", onclick: (event) => {
        if (shown.has(key)) shown.delete(key); else shown.add(key);
        event.currentTarget.setAttribute("aria-pressed", String(shown.has(key)));
        repaint();
      } }, label)));
    const plot = h("div", { class: "ft-r-plot" }, svg, legend);
    const cursor = h("input", { type: "range", min: "0", step: "1", "aria-label": "Starting price", oninput: () => chooseRow(+cursor.value) });
    const spot = h("b", { class: "ft-r-spot" });
    const metrics = h("dl", { class: "ft-r-metrics", "aria-live": "polite", "aria-label": "Responses and scenario ranges" });
    const zones = h("div", { class: "ft-r-zones" });
    const detail = h("aside", { class: "ft-r-detail", "aria-label": "Scenario inspector" }, h("div", { class: "ft-r-node" }, h("span", null, "Starting price"), spot), cursor, metrics,
      h("p", { class: "ft-r-range-caption" }, "Ranges cover the 10th–90th scenario percentiles."), zones);
    const evidence = h("p", { class: "ft-r-evidence" });
    const method = h("details", { class: "ft-r-method" }, h("summary", null, "Model and assumptions"), h("p", null,
      "The model reprices the same option inventory after an up or down shock. Ratios compare modeled price movement and volatility with a baseline at each starting price. Dealer inventory and impact are assumptions. A zone requires a material change supported across scenarios."));
    const stage = h("div", { class: "ft-r-stage", hidden: true }, h("div", { class: "ft-r-grid-wrap" }, plot, detail), evidence, method);
    let live = true, shown0 = false;
    host.setAttribute("aria-busy", "true");
    styled.then((ok) => {
      if (!live) return;
      host.removeAttribute("aria-busy");
      if (!ok) {
        host.replaceChildren(h("p", { class: "ft-r-unstyled", role: "status" }, "The response workspace could not load its styles. Reload the page to try again."));
        return;
      }
      host.replaceChildren(h("div", { class: "ft-r-source-row" }, source, h("div", { class: "ft-r-tools" }, file, choose, save)), status, controls, empty, site.el, stage);
      empty.hidden = site.has;
      site.el.hidden = !site.has;
      shown0 = true;
      repaint();
    });

    function say(text, error = false) {
      status.hidden = !text;
      status.dataset.error = String(error);
      status.textContent = text;
    }

    function repaint() {
      if (shown0 && !host.hidden && !site.el.hidden) site.repaint();
      if (!shown0 || !model || !result || host.hidden || plot.clientWidth < 1) return;
      drawing = chart(svg, Math.max(270, Math.floor(plot.clientWidth)), model.history, result, selected, shown);
    }

    function update(card) {
      const next = build(card);
      if (next.key === site.key) { repaint(); return; }
      const was = site, held = was.el.contains(document.activeElement), at = was.reading ? was.reading() : null;
      site = next;
      next.el.dataset.still = "1";
      next.el.hidden = model ? was.el.hidden : !next.has;
      if (!model) { empty.hidden = next.has; source.textContent = lead(next.has); }
      if (!shown0) return;
      was.el.replaceWith(next.el);
      if (UI.lux) UI.lux.settle(next.el);
      repaint();
      if (next.read) next.read(at);
      const pic = held && next.el.querySelector("svg[tabindex]");
      if (pic) pic.focus({ preventScroll: true });
    }

    function chooseRow(index) {
      if (!result || !result.rows.length) return;
      selected = clamp(index, 0, result.rows.length - 1);
      const row = result.rows[selected];
      cursor.value = String(selected);
      cursor.setAttribute("aria-valuetext", price(row.price));
      spot.textContent = price(row.price);
      metrics.replaceChildren(...SERIES.map(([key, label]) => h("div", { "data-series": key }, h("dt", null, label), h("dd", null,
        h("b", null, ratio(row[key])), h("span", null, ratio(row[key + "Low"]) + " – " + ratio(row[key + "High"]))))));
      for (const b of zones.querySelectorAll("button")) b.setAttribute("aria-pressed", String(+b.dataset.index === selected));
      if (drawing) {
        const y = drawing.y(row.price);
        drawing.guide.setAttribute("y1", y);
        drawing.guide.setAttribute("y2", y);
      }
    }

    function showResult(next) {
      const focus = result?.rows[selected]?.price || model.meta.spot;
      result = next;
      const ready = next.rows.length > 0;
      selected = ready ? midpoint(next.rows, focus) : 0;
      save.disabled = !ready;
      detail.hidden = legend.hidden = !ready;
      stage.hidden = false;
      empty.hidden = true;
      site.el.hidden = true;
      cursor.max = String(Math.max(0, next.rows.length - 1));
      zones.replaceChildren(...next.zones.map((zone) => {
        const index = midpoint(next.rows, zone.center);
        return h("button", { type: "button", class: "ft-r-zone-btn", "data-kind": zone.kind, "data-index": index, onclick: () => chooseRow(index) },
          ZONES[zone.kind] || "Response zone", h("b", null, price(zone.low) + " – " + price(zone.high)));
      }));
      if (ready && !next.zones.length) zones.append(h("p", null, "No zone passed the response and support thresholds."));
      const c = next.coverage || {};
      evidence.textContent = ready ? [next.contractCount + " option series", count(c.prints) + " prints", count(c.signedPrints) + " with eligible side", "±" + percent(next.shockPct / 100, 2) + " test shock", c.scope].filter(Boolean).join(" · ")
        : "Response withheld. " + (model.meta.withheld || "This horizon lacks enough eligible option series.");
      say("");
      repaint();
      if (ready) chooseRow(selected);
    }

    function evaluate() {
      if (!model) return;
      const stamp = ++revision;
      clearTimeout(timer);
      const scenario = { minutes: +horizon.value, liquidity: liquidity.value, inventory: inventory.value };
      const key = JSON.stringify(scenario);
      if (cache.has(key)) { showResult(cache.get(key)); return; }
      save.disabled = true;
      say("Calculating the response…");
      timer = setTimeout(() => {
        if (stamp !== revision) return;
        try {
          const next = model.evaluate(scenario);
          cache.set(key, next);
          showResult(next);
        } catch {
          stage.hidden = true;
          say("This snapshot could not be evaluated for the selected scenario.", true);
        }
      }, 0);
    }

    function options(field, values, title, defaultValue) {
      field.replaceChildren(...values.map((value) => h("option", { value }, title(value))));
      field.value = String(values.includes(defaultValue) ? defaultValue : values[0]);
    }

    file.addEventListener("change", async () => {
      const picked = file.files[0];
      file.value = "";
      if (!picked) return;
      if (picked.size > 10 * 1024 * 1024) { say("Choose a JSON snapshot up to 10 MB.", true); return; }
      choose.disabled = true;
      say("Reading the snapshot…");
      try {
        let input;
        try { input = JSON.parse(await picked.text()); } catch { throw new Error("Choose a valid JSON snapshot."); }
        const next = UI.researchModel.load(input, { symbol: ticker });
        if (next.meta.symbol !== ticker) throw new Error("Choose a snapshot for " + ticker + ".");
        cache.clear();
        result = null;
        model = next;
        options(horizon, next.meta.minutes, (n) => n + " min", 30);
        options(liquidity, next.meta.liquidity, (n) => SHOCK[n] || n, "normal");
        options(inventory, next.meta.inventory, (n) => SHOCK[n] || n, "ensemble");
        const at = new Date(next.meta.asOf);
        source.textContent = [next.meta.source, MODES[next.meta.captureMode], Number.isFinite(+at) ? CLOCK.format(at) + " TRT" : null].filter(Boolean).join(" · ");
        controls.hidden = !next.meta.modelReady;
        choose.textContent = "Replace snapshot";
        evaluate();
      } catch (error) { say(error instanceof Error ? error.message : "The snapshot could not be opened.", true); }
      finally { choose.disabled = false; }
    });
    save.addEventListener("click", () => {
      if (!result?.rows.length) return;
      const href = URL.createObjectURL(new Blob([model.csv(result)], { type: "text/csv;charset=utf-8" }));
      const link = h("a", { href, download: ticker + "-price-response-" + result.minutes + "m.csv" });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 4000);
    });
    svg.addEventListener("click", (event) => {
      if (!drawing || !result?.rows.length) return;
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      if (point.x < drawing.left || point.x > drawing.right || point.y < drawing.top || point.y > drawing.bottom) return;
      const wanted = drawing.hi - (point.y - drawing.top) / (drawing.bottom - drawing.top) * (drawing.hi - drawing.lo);
      chooseRow(midpoint(result.rows, wanted));
    });
    if (typeof ResizeObserver === "function") {
      resize = new ResizeObserver(repaint);
      resize.observe(plot);
      resize.observe(host);
    }
    return Object.freeze({ repaint, update, destroy() { live = false; revision++; clearTimeout(timer); resize?.disconnect(); host.removeAttribute("aria-busy"); host.replaceChildren(); } });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { tickerResponse: Object.freeze({ mount }) }));
})();
