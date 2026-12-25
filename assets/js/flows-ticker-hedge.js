(() => {
  "use strict";

  const GEO = Object.freeze({ TOP: 24, FOOT: 38, AXIS: 22, LABEL: 84, LABEL_PHONE: 58, NARROW: 620, PAST: 0.22, STRIP: 0.27, GAP: 18, COL_GAP: 2, CLOSES: 30, FAINT: 0.05, FULL: 0.9, BEND: 0.72 });
  const FULL = 999, SIDE = 20, EVEN = 0.02, YEAR = 252, LOT = 100, PRICES = 81;

  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

  function readable(q) {
    return Boolean(q && q.v === 1 && q.spot > 0 && q.span > 0 && q.vol > 0 && q.unit > 0 && Array.isArray(q.days) && q.days.length > 1 && q.days.every(isDay)
      && Array.isArray(q.g) && q.g.length === q.days.length && q.g.every((r) => Array.isArray(r) && r.length === 2 * SIDE + 1 && r.every(fin)));
  }

  const priceAt = (q, j) => q.spot * Math.exp(q.span * (j - SIDE) / SIDE);
  const placeOf = (q, price) => (price > 0 ? SIDE + SIDE * Math.log(price / q.spot) / q.span : NaN);
  const inside = (q, price) => { const at = placeOf(q, price); return at >= -1e-9 && at <= 2 * SIDE + 1e-9; };

  function gammaAt(q, i, price) {
    if (!inside(q, price)) return null;
    const at = clamp(placeOf(q, price), 0, 2 * SIDE), a = Math.min(2 * SIDE - 1, Math.floor(at)), row = q.g[i];
    return (row[a] + (row[a + 1] - row[a]) * (at - a)) * q.unit;
  }

  function sharesTo(q, i, price) {
    if (!inside(q, price)) return null;
    const to = clamp(placeOf(q, price), 0, 2 * SIDE), up = to >= SIDE, dir = up ? 1 : -1, step = q.span / SIDE;
    const f = (at) => { const x = priceAt(q, at); return LOT * gammaAt(q, i, x) / x; };
    let sum = 0, at = SIDE;
    while (up ? at < to - 1e-12 : at > to + 1e-12) {
      const next = up ? Math.min(to, at + 1) : Math.max(to, at - 1);
      sum += (f(at) + f(next)) / 2 * Math.abs(next - at) * step * dir;
      at = next;
    }
    return sum === 0 ? 0 : -sum;
  }

  const moneyTo = (q, i, price) => { const n = sharesTo(q, i, price); return n === null ? null : n * price; };

  function flipsOf(q, i) {
    const row = q.g[i], out = [];
    let last = -1;
    row.forEach((v, j) => {
      if (v === 0) return;
      if (last >= 0 && (row[last] < 0) !== (v < 0)) out.push(priceAt(q, j - last > 1 ? (j + last) / 2 : last + row[last] / (row[last] - v)));
      last = j;
    });
    return out;
  }

  const coneAt = (q, i) => { const s = q.vol * Math.sqrt(i / YEAR); return [q.spot * Math.exp(-s), q.spot * Math.exp(s)]; };
  const stateAt = (q, i) => { const v = q.g[i][SIDE] / FULL; return Math.abs(v) < EVEN ? 0 : v < 0 ? -1 : 1; };

  function turnOf(q) {
    const now = stateAt(q, 0);
    if (now === 0) return null;
    const at = q.days.findIndex((d, i) => i > 0 && stateAt(q, i) === -now);
    return at < 0 ? null : at;
  }

  function headline(q, day) {
    const now = stateAt(q, 0), turn = turnOf(q);
    if (now === 0) return "Close to balance here: hedges add little either way.";
    if (turn !== null) return (now < 0 ? "Short gamma here now, long" : "Long gamma here now, short") + " after the " + day(q.days[turn]) + " close.";
    return now < 0 ? "Short gamma here: hedges push with the move." : "Long gamma here: hedges lean against the move.";
  }

  function stopsOf(row) {
    const strength = (v) => (v === 0 ? 0 : GEO.FAINT + (GEO.FULL - GEO.FAINT) * Math.pow(Math.abs(v) / FULL, GEO.BEND)), out = [];
    const tone = (v) => (v < 0 ? "amber" : "ice"), n = row.length - 1;
    for (let k = 0; k <= n; k++) {
      const v = row[n - k], was = k ? row[n - k + 1] : v;
      if (k && v * was < 0) { const at = (k - 1 + was / (was - v)) / n; out.push([at, tone(was), 0], [at, tone(v), 0]); }
      out.push([k / n, tone(v === 0 ? was : v), strength(v)]);
    }
    return out;
  }

  function targets(q, levels) {
    const day = q.spot * Math.exp(q.vol / Math.sqrt(YEAR)), low = q.spot * q.spot / day;
    const rows = [["+1 SD day", day, "step"], ["\u22121 SD day", low, "step"], ...[0.9, 0.95, 1.05, 1.1].map((k) => [(k > 1 ? "+" : "\u2212") + Math.round(Math.abs(k - 1) * 100) + "%", q.spot * k, "step"])];
    for (const l of levels || []) if (fin(l.px) && l.px > 0 && Math.abs(l.px / q.spot - 1) > 0.0005) rows.push([l.label, l.px, "level"]);
    return rows.filter((r) => inside(q, r[1])).sort((a, b) => b[1] - a[1]);
  }

  function volumeOf(card) {
    const V = card && card.panels && card.panels.variation, I = V && V.status === "ok" ? V.inputs : null;
    return I && fin(I.adv) && I.adv > 0 ? I.adv : null;
  }

  if (typeof document === "undefined") {
    globalThis.__HedgeTest = Object.freeze({ GEO, SIDE, readable, priceAt, placeOf, gammaAt, sharesTo, moneyTo, flipsOf, coneAt, stateAt, turnOf, headline, stopsOf, targets, volumeOf });
    return;
  }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.hedgeMap) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, pathOf, clip, nextId, f1, hue, fade } = L;
  const VIEWS = new WeakMap();
  const holder = document.querySelector('i[data-defer="hedgemap"][data-css]'), href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });
  const TOKEN = Object.freeze({ callWall: "--lvl-call", putWall: "--lvl-put", flip: "--lvl-flip", maxPain: "--lvl-pain" });
  const txt = (g, x, y, t, cls, anchor) => s("text", { class: cls || "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || "start", text: t }, g);
  const act = (v) => (v < 0 ? "sell " : "buy ") + F.money(Math.abs(v));

  function levelsIn(x) {
    const lv = x.levels || {}, at = (k) => (lv[k] && fin(lv[k].px) ? lv[k].px : null);
    return [["callWall", "Call wall", at("call_wall")], ["putWall", "Put wall", at("put_wall")], ["flip", "Flip", at("gamma_flip")], ["maxPain", "Max pain", at("max_pain")]].filter((l) => l[2] !== null).map(([id, label, px]) => ({ id, label, px }));
  }

  function sheet(m, x, K) {
    const q = x.eng && x.eng.hedge;
    if (!readable(q)) return false;
    const ticker = x.card.ticker, prev = VIEWS.get(m), adv = volumeOf(x.card), levels = levelsIn(x), closes = (x.closes || []).filter((r) => fin(r[1]) && r[1] > 0);
    const api = { q, ticker, day: prev && prev.ticker === ticker ? Math.min(prev.day, q.days.length - 1) : 0, hover: null, geo: null, light: () => {} };
    VIEWS.set(m, api);
    const pic = h("div", { class: "lx-plot hm-pic" }), figs = h("div", { class: "ls-figs" }), to = h("section", { class: "ls-p" }), off = h("section", { class: "ls-p hm-off" });
    const cover = x.eng.zeroGamma && fin(x.eng.zeroGamma.coverage) ? x.eng.zeroGamma.coverage : null, thin = cover !== null && cover < 0.5;
    const three = window.FlowsUI.luxName ? window.FlowsUI.luxName.model.reads(x.card, q.spot) : null;
    const note = [cover === null ? null : "Holds " + F.pct(Math.min(1, cover), 0) + " of the gamma the feed counts.", three && three.split ? "Other reads of this book disagree on its sign." : null].filter(Boolean).join(" ");
    const src = x.eng.quotes, read = src && src.basis === "preclose" && src.at ? "Priced at " + F.time(src.at) + ", with the stock at " + F.px(q.spot) + "." : "Priced with the stock at " + F.px(q.spot) + ".";
    const f = K.frame(m, { title: "Hedging map", say: headline(q, F.day), tools: null, body: [
      h("div", { class: "ls-c hm-l" }, pic, h("p", { class: "ls-key hm-keys" }, h("span", { class: "hm-k is-ice" }, h("i", null), "long gamma, calms"), h("span", { class: "hm-k is-amber" }, h("i", null), "short gamma, amplifies"), h("span", { class: "hm-k is-cone" }, h("i", null), "one standard deviation"))),
      h("div", { class: "ls-c hm-r" }, figs, to, off, h("p", { class: "ls-key", "data-thin": thin || (three && three.split) ? "1" : null }, note), h("p", { class: "ls-key" }, "Positions of " + F.day(q.days[0]) + ", held still; dealers long calls and short puts."), h("p", { class: "ls-key" }, read))] });
    const when = (i) => (i === 0 ? "Next session" : "After " + F.day(q.days[i]));
    const shareOf = (v) => (adv === null || v === null ? DASH : F.pct(Math.abs(v) / adv, 1));

    function side() {
      const i = api.day, g = q.g[i][SIDE] * q.unit, up = q.spot * Math.exp(q.vol / Math.sqrt(YEAR)), down = q.spot * q.spot / up, a = moneyTo(q, i, up), b = moneyTo(q, i, down), st = stateAt(q, i);
      const move = (label, v) => h("div", null, h("span", null, label), h("b", { "data-tone": L.toneOf(v) }, F.money(v, true)), h("i", null, adv === null ? "no typical volume held" : shareOf(v) + " of a typical day"));
      figs.replaceChildren(h("div", null, h("span", null, "Gamma here, per 1%"), h("b", { "data-tone": g < 0 ? "amber" : "ice" }, F.money(g, true)), h("i", null, st === 0 ? "close to balance" : st < 0 ? "short gamma" : "long gamma")), move("If up one SD day", a), move("If down one SD day", b));
      const rows = targets(q, levels).map(([label, px, kind]) => ({ label, px, kind, v: moneyTo(q, i, px) })), top = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
      to.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "Dealers must trade"), h("span", null, when(i).toLowerCase().replace(/^after (.)/, (t, c) => "after " + c.toUpperCase()) + ", if price goes to")),
        h("table", { class: "ls-tb hm-tb" }, h("thead", null, h("tr", null, ["To", "Price", "Buy + or sell \u2212", "Of a day"].map((t) => h("th", { scope: "col", title: t === "Of a day" ? "Share of a typical day\u2019s dollar volume" : null }, t)))),
          h("tbody", null, rows.map((r) => h("tr", { "data-step": r.kind === "step" ? "1" : null }, h("th", { scope: "row" }, r.label), h("td", null, F.px(r.px)), h("td", { "data-tone": L.toneOf(r.v) }, h("u", { class: "hm-bar", "aria-hidden": "true", style: { "--w": String(Math.abs(r.v) / top) } }), F.money(r.v, true)), h("td", { class: "ls-dim" }, shareOf(r.v)))))));
    }

    function leaves() {
      const list = q.off || [], sum = list.reduce((a, r) => a + r[1], 0), top = Math.max(0.0001, ...list.map((r) => r[1]));
      off.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "What expires"), h("span", null, list.length ? F.pct(sum, 0) + " of today\u2019s gamma, both signs" : "")),
        list.length ? h("div", { class: "hm-list" }, list.map(([d, v]) => { const i = q.days.indexOf(d), b = h("button", { type: "button", class: "hm-exp", "aria-pressed": String(i >= 0 && i === api.day), disabled: i < 0 ? "" : null }, h("span", null, F.day(d)), h("u", { "aria-hidden": "true", style: { "--w": String(v / top) } }), h("b", null, F.pct(v, 0))); b.addEventListener("click", () => pick(api.day === i ? 0 : i)); return b; }))
          : h("p", { class: "ls-none" }, "No large expiry inside the next " + (q.days.length - 1) + " sessions."));
    }

    function pick(i) { if (i < 0) return; api.day = i; side(); leaves(); api.light(); }
    api.pick = pick;

    function draw(el, W, H) {
      const narrow = W < GEO.NARROW, room = narrow ? GEO.LABEL_PHONE : GEO.LABEL, xr = W - room, xs = Math.round(xr * GEO.PAST), xf = narrow ? xr : Math.round(xr * (1 - GEO.STRIP)) - GEO.GAP, y0 = GEO.TOP, y1 = H - GEO.FOOT, n = q.days.length, col = (xf - xs) / n;
      const Y = (p) => y1 - (placeOf(q, p) / (2 * SIDE)) * (y1 - y0), X = (i) => xs + i * col, lo = priceAt(q, 0), hi = priceAt(q, 2 * SIDE);
      const svg = svgIn(el, W, H, ticker + " hedging map: dealer gamma by price over the next " + (n - 1) + " sessions. " + headline(q, F.day) + " Arrow keys read it."), defs = s("defs", null, svg);
      const step = nice((hi - lo) / Math.max(3, (y1 - y0) / 56)), marks = [];
      for (let v = Math.ceil(lo / step) * step; v < hi; v += step) marks.push(v);
      s("path", { class: "lx-hair", d: marks.map((v) => `M0 ${Math.round(Y(v)) + 0.5}H${xs}`).join("") }, svg);
      const cols = q.g.map((row, i) => {
        const id = nextId("hm"), gr = s("linearGradient", { id, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
        for (const [at, tone, a] of stopsOf(row)) s("stop", { offset: at, "stop-color": hue(tone), "stop-opacity": a }, gr);
        return s("rect", { class: "hm-col", "data-i": i, x: f1(X(i) + GEO.COL_GAP / 2), y: y0, width: f1(Math.max(1, col - GEO.COL_GAP)), height: y1 - y0, rx: Math.min(4, col / 4), fill: `url(#${id})` }, svg);
      });
      q.g.forEach((row, i) => { for (const p of flipsOf(q, i)) s("path", { class: "hm-flip", d: `M${f1(X(i) + 1)} ${f1(Y(p))}H${f1(X(i + 1) - 1)}` }, svg); });
      const edge = (k) => q.days.map((d, i) => [X(i), Y(clamp(coneAt(q, i)[k], lo, hi))]);
      for (const k of [0, 1]) s("path", { class: "hm-cone", d: smooth(edge(k)) }, svg);
      const shown = closes.filter((r) => String(r[0]).slice(0, 10) <= q.days[0]).slice(-GEO.CLOSES);
      if (shown.length > 1) {
        const P = shown.map((r, i) => [2 + i / (shown.length - 1) * (xs - 4), Y(clamp(r[1], lo, hi))]);
        s("path", { d: pathOf(P) + `L${f1(P[P.length - 1][0])} ${y1}L${f1(P[0][0])} ${y1}Z`, fill: fade(svg, "white", 0.1, 0, nextId("hc")) }, svg);
        beam(svg, pathOf(P), { w: 1.6, k: 0.5 });
        if (!narrow) txt(svg, 2, H - GEO.AXIS, F.day(shown[0][0]));
      }
      s("path", { class: "ls-spot", d: `M${xs} ${f1(Y(q.spot))}H${xf}` }, svg);
      point(svg, xs - 1, Y(q.spot), { r: 3, k: 1 });
      const used = [Y(q.spot)], put = (y, t, cls, token) => { const at = [y, y - 13, y + 13].find((v) => v > y0 - 6 && v < y1 + 4 && !used.some((u) => Math.abs(u - v) < 12.9)); if (at === undefined || (!token && at !== y)) return; used.push(at); const e = txt(svg, xr + 8, at + 4, t, cls); if (token) e.setAttribute("style", "fill:var(" + token + ")"); };
      for (const l of levels) if (l.px > lo && l.px < hi) { s("path", { class: "hm-level", d: `M${xs} ${Math.round(Y(l.px)) + 0.5}H${xf}`, stroke: `var(${TOKEN[l.id]})` }, svg); put(Y(l.px), narrow ? F.strike(l.px) : l.label.replace(" wall", "").replace("Max pain", "Pain") + " " + F.strike(l.px), "lx-tx-2", TOKEN[l.id]); }
      for (const v of marks) put(Y(v), F.px(v, step < 1 ? 2 : 0), "lx-tx-3");
      txt(svg, xr + 8, Y(q.spot) + 4, F.px(q.spot), "lx-tx-1");
      txt(svg, xs + 2, 14, narrow ? "Next " + (n - 1) + " sessions" : "Dealer gamma, next " + (n - 1) + " sessions", "lx-tx-2");
      if (!narrow) txt(svg, 2, 14, shown.length + " closes");
      const every = Math.max(1, Math.ceil(46 / col)), goneAt = new Map(q.off || []), seat = [];
      for (const [d, v] of [...goneAt].sort((a, b) => b[1] - a[1])) { const i = q.days.indexOf(d); if (i < 0) continue; const cx = X(i); s("path", { class: "hm-gone", d: `M${f1(cx)} ${y1 + 3}v6` }, svg); if (seat.every((u) => Math.abs(u - cx) > 34) && cx < xf - 14) { seat.push(cx); txt(svg, cx, H - 5, "\u2212" + F.pct(v, 0), "hm-tx", "middle"); } }
      q.days.forEach((d, i) => { if (i % every === 0 && X(i) + 40 < xf + 12) txt(svg, X(i) + 1, H - GEO.AXIS, i ? F.day(d) : "Now"); });
      const over = s("g", { "aria-hidden": "true" }, svg), strip = narrow ? null : s("g", { "aria-hidden": "true" }, svg), xt = xf + GEO.GAP;

      function curve(i) {
        if (!strip) return null;
        strip.replaceChildren();
        const pts = Array.from({ length: PRICES }, (_, k) => { const p = priceAt(q, 2 * SIDE * k / (PRICES - 1)); return [moneyTo(q, i, p), p]; });
        const a = Math.min(0, ...pts.map((p) => p[0])), b = Math.max(0, ...pts.map((p) => p[0])), T = (v) => xt + (v - a) / ((b - a) || 1) * (xr - xt - 6), z = Math.round(T(0)) + 0.5, line = pts.map((p) => [T(p[0]), Y(p[1])]), d = pathOf(line);
        s("path", { class: "lx-rule-l", d: `M${z} ${y0}V${y1}` }, strip);
        for (const [tone, l, r] of [["down", xt - 4, z], ["up", z, xr]]) { const c = clip(strip, l, 0, Math.max(0, r - l), H); s("path", { d: d + `L${z} ${f1(line[line.length - 1][1])}L${z} ${f1(line[0][1])}Z`, fill: hue(tone), "fill-opacity": 0.13, "clip-path": c }, strip); beam(strip, d, { tone, w: 1.8, k: 0.6, clip: c }); }
        txt(strip, xt, 14, "Dealers must trade", "lx-tx-2");
        if (a < 0) txt(strip, xt, H - GEO.AXIS, "sell " + F.money(-a), "lx-tx-3");
        if (b > 0 && (a === 0 || xr - xt > 170)) txt(strip, xr - 6, H - GEO.AXIS, "buy " + F.money(b), "lx-tx-3", "end");
        txt(strip, xt, H - 5, when(i).toLowerCase().replace(/^after (.)/, (t, c) => "after " + c.toUpperCase()), "lx-tx-3");
        return T;
      }

      api.geo = { X, Y, col, xs, xf, y0, y1, cols };
      api.light = () => {
        const at = api.hover, i = at ? at.i : api.day, T = curve(i);
        over.replaceChildren();
        if (at || api.day > 0) s("rect", { class: "hm-on", x: f1(X(i)), y: y0 - 2, width: f1(col), height: y1 - y0 + 4, rx: 5 }, over);
        if (!at) { svg.removeAttribute("data-esc"); f.say(null); return; }
        svg.dataset.esc = "first";
        const p = at.p, v = moneyTo(q, i, p), g = gammaAt(q, i, p);
        s("path", { class: "ls-cross", d: `M0 ${f1(Y(p))}H${xr}` }, over);
        point(over, X(i) + col / 2, Y(p), { tone: g < 0 ? "amber" : "ice", r: 3.4, k: 1 });
        if (T) point(over, T(v), Y(p), { tone: L.toneOf(v), r: 3, k: 1 });
        f.say(when(i) + ", to " + F.px(p) + ": dealers " + act(v) + (adv === null ? "." : ", " + shareOf(v) + " of a day."));
      };
      const at = (e) => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height; return x < xs || x > xf || y < y0 || y > y1 ? null : { i: clamp(Math.floor((x - xs) / col), 0, n - 1), p: priceAt(q, 2 * SIDE * (y1 - y) / (y1 - y0)) }; };
      const move = (e) => { api.hover = at(e); api.light(); };
      svg.addEventListener("pointermove", move);
      svg.addEventListener("pointerdown", move);
      svg.addEventListener("pointerleave", () => { api.hover = null; api.light(); });
      svg.addEventListener("click", (e) => { const a = at(e); if (a) pick(a.i); });
      svg.addEventListener("blur", () => { api.hover = null; api.light(); });
      svg.tabIndex = 0;
      svg.addEventListener("keydown", (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (e.key === "Enter" && api.hover) { pick(api.hover.i); return; }
        if (!d && !(e.key === "Escape" && api.hover)) return;
        e.preventDefault();
        if (!d) { e.stopPropagation(); api.hover = null; api.light(); return; }
        const was = api.hover || { i: api.day, p: q.spot };
        api.hover = { i: clamp(was.i + d[0], 0, n - 1), p: priceAt(q, clamp(placeOf(q, was.p) + d[1] * (e.shiftKey ? 5 : 1), 0, 2 * SIDE)) };
        api.light();
        UI.announce(m.querySelector(".ls-say").textContent);
      });
      api.light();
    }

    side();
    leaves();
    stage(pic, draw);
    return true;
  }

  function nice(raw) { const m = Math.pow(10, Math.floor(Math.log10(raw))), k = raw / m; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * m; }

  const info = () => ({ title: "Hedging map", lead: "How much dealers must trade as price moves, tonight and over fifteen sessions.", sections: [
    { title: "Reading it", lines: ["Up is price, across is time. Each column is the book after that close.", "Blue is long gamma: dealers sell rallies and buy dips.", "Amber is short gamma: dealers buy rallies and sell dips.", "The gold line is where the sign turns."] },
    { title: "What dealers must trade", lines: ["The stock needed to stay hedged if price goes there in one session.", "It adds up the gamma between today\u2019s price and that price.", "A typical day is the name\u2019s average daily dollar volume."] },
    { title: "What it assumes", lines: ["Dealers are long every call and short every put, the feed\u2019s convention.", "Tonight\u2019s open interest stays; only expiries leave.", "Each strike keeps its implied volatility.", "New trades will change it. It is a map, not a forecast."] }] });

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { hedgeMap: Object.freeze({ ready: styled, sheet, info, of: (m) => VIEWS.get(m) || null }) }));
})();
